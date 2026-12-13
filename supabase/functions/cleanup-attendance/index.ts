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

Deno.serve(async (req) => {
  const secret = Deno.env.get("CRON_SECRET") ?? "";
  const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "";
  const headerSecret = req.headers.get("x-cron-secret") ?? "";
  const authHeader = req.headers.get("Authorization") ?? "";

  const authorized = (secret && headerSecret === secret) ||
    (serviceKey && authHeader === `Bearer ${serviceKey}`);
  if (!authorized) {
    return new Response(JSON.stringify({ error: "Tidak terotorisasi" }), {
      status: 401,
      headers: { "Content-Type": "application/json" },
    });
  }

  const supabase = createClient(
    Deno.env.get("SUPABASE_URL") ?? "",
    serviceKey,
    { auth: { autoRefreshToken: false, persistSession: false } },
  );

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
});
