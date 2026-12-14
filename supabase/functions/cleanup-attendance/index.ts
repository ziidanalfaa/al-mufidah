// ============================================================================
// Edge Function: cleanup-attendance
// Menghapus foto absen mandiri (GPS) yang sudah melewati 7 hari dari bucket
// privat "attendance-photos" dan mengosongkan kolom photo_url.
// Riwayat attendance (status hadir/izin/sakit/alpa) TIDAK dihapus.
//
// Dipanggil terjadwal (mis. cron-job.org / GitHub Actions) setiap hari:
//   POST https://<PROJECT_REF>.supabase.co/functions/v1/cleanup-attendance
//   Header: x-cron-secret: <CRON_SECRET>   (atau Authorization: Bearer <SERVICE_ROLE_KEY>)
// Pasang: supabase functions deploy cleanup-attendance
//         supabase secrets set CRON_SECRET=<rahasia-acak>
// ============================================================================
import { createClient } from "jsr:@supabase/supabase-js@2";

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type, x-cron-secret",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...cors, "Content-Type": "application/json" },
  });
}

function keyFromJsonEnv(name: string): string {
  try {
    const raw = Deno.env.get(name) ?? "";
    if (!raw) return "";
    const parsed = JSON.parse(raw);
    return String(parsed.default ?? Object.values(parsed)[0] ?? "");
  } catch {
    return "";
  }
}

async function handleRequest(req: Request): Promise<Response> {
  if (req.method === "OPTIONS") return new Response(null, { headers: cors });
  if (req.method !== "POST") return json({ error: "Method tidak diizinkan" }, 405);

  const supabaseUrl = Deno.env.get("SUPABASE_URL") ?? "";
  const secret = Deno.env.get("CRON_SECRET") ?? "";
  const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ??
    Deno.env.get("SUPABASE_SECRET_KEY") ?? keyFromJsonEnv("SUPABASE_SECRET_KEYS");
  const anonKey = Deno.env.get("SUPABASE_ANON_KEY") ?? keyFromJsonEnv("SUPABASE_PUBLISHABLE_KEYS");
  const headerSecret = req.headers.get("x-cron-secret") ?? "";
  const authHeader = req.headers.get("Authorization") ?? "";

  const supabase = createClient(
    supabaseUrl,
    serviceKey,
    { auth: { autoRefreshToken: false, persistSession: false } },
  );

  // Terotorisasi bila: (a) cron dengan CRON_SECRET, (b) service role key,
  // atau (c) pengguna yang sedang login sebagai ketua/admin dari aplikasi
  // (tombol "Bersihkan Sekarang").
  let authorized = Boolean(secret && headerSecret === secret) ||
    Boolean(serviceKey && authHeader === `Bearer ${serviceKey}`);
  if (!authorized) {
    try {
      const token = authHeader.replace(/^Bearer\s+/i, "").trim();
      if (token && anonKey) {
        const anon = createClient(supabaseUrl, anonKey, {
          auth: { autoRefreshToken: false, persistSession: false },
        });
        const { data: userData } = await anon.auth.getUser(token);
        if (userData?.user) {
          const { data: prof } = await supabase
            .from("profiles")
            .select("role, status")
            .eq("id", userData.user.id)
            .maybeSingle();
          if (prof && prof.status === "aktif" && (prof.role === "admin" || prof.role === "ketua")) {
            authorized = true;
          }
        }
      }
    } catch {
      authorized = false;
    }
  }
  if (!authorized) {
    return new Response(JSON.stringify({ error: "Tidak terotorisasi" }), {
      status: 401,
      headers: { "Content-Type": "application/json" },
    });
  }

  const nowIso = new Date().toISOString();
  const { data: rows, error } = await supabase
    .from("attendance")
    .select("id, photo_url")
    .not("photo_url", "is", null)
    .lt("photo_expires_at", nowIso)
    .limit(500);

  if (error) {
    return new Response(JSON.stringify({ error: error.message }), {
      status: 500,
      headers: { "Content-Type": "application/json" },
    });
  }
  if (!rows || rows.length === 0) {
    return new Response(JSON.stringify({ cleaned: 0 }), {
      headers: { "Content-Type": "application/json" },
    });
  }

  const paths = rows
    .map((r) => String(r.photo_url))
    .filter((p) => p && !p.startsWith("data:"));
  if (paths.length) {
    const { error: removeError } = await supabase.storage
      .from("attendance-photos")
      .remove(paths);
    if (removeError) console.warn("remove:", removeError.message);
  }

  const ids = rows.map((r) => r.id);
  const { error: updateError } = await supabase
    .from("attendance")
    .update({ photo_url: null })
    .in("id", ids);
  if (updateError) {
    return new Response(JSON.stringify({ error: updateError.message }), {
      status: 500,
      headers: { "Content-Type": "application/json" },
    });
  }

  return new Response(JSON.stringify({ cleaned: rows.length }), {
    headers: { "Content-Type": "application/json" },
  });
}

Deno.serve(async (req) => {
  try {
    const response = await handleRequest(req);
    // Pastikan header CORS selalu ada agar browser dapat membaca pesan error asli.
    const headers = new Headers(response.headers);
    Object.entries(cors).forEach(([k, v]) => headers.set(k, v));
    return new Response(response.body, { status: response.status, headers });
  } catch (e) {
    return json({ error: "Gagal menjalankan cleanup: " + (e instanceof Error ? e.message : String(e)) }, 500);
  }
});
