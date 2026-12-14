// ============================================================================
// Edge Function: admin-users
// Dipakai aplikasi untuk operasi yang membutuhkan service_role:
//   - action "create"         : admin/ketua membuat akun anggota/admin baru
//   - action "resetPassword"  : admin/ketua mereset kata sandi anggota
//   - action "deleteUser"     : menghapus akun NONAKTIF permanen
// Pasang: supabase functions deploy admin-users
// (Tidak ada rahasia yang ditulis di sini — gunakan env bawaan Supabase:
//  SUPABASE_URL, SUPABASE_ANON_KEY, SUPABASE_SERVICE_ROLE_KEY.)
// ============================================================================
import { createClient } from "jsr:@supabase/supabase-js@2";

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...cors, "Content-Type": "application/json" },
  });
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: cors });
  if (req.method !== "POST") return json({ error: "Method tidak diizinkan" }, 405);

  const supabaseUrl = Deno.env.get("SUPABASE_URL") ?? "";
  // Kunci baru Supabase: sb_publishable_*/sb_secret_* juga disediakan lewat
  // SUPABASE_PUBLISHABLE_KEYS / SUPABASE_SECRET_KEYS (JSON) pada runtime baru.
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
  const anonKey = Deno.env.get("SUPABASE_ANON_KEY") ?? keyFromJsonEnv("SUPABASE_PUBLISHABLE_KEYS");
  const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? Deno.env.get("SUPABASE_SECRET_KEY") ?? keyFromJsonEnv("SUPABASE_SECRET_KEYS");
  const authHeader = req.headers.get("Authorization") ?? "";
  const accessToken = authHeader.replace(/^Bearer\s+/i, "").trim();

  // 1) Verifikasi pemanggil (harus login & berhak).
  // JWT diteruskan secara eksplisit ke getUser(token) — jangan mengandalkan
  // header global/sesi penyimpanan yang tidak ada di lingkungan Deno.
  const service = createClient(supabaseUrl, serviceKey, {
    auth: { autoRefreshToken: false, persistSession: false },
  });

  const callerClient = createClient(supabaseUrl, anonKey, {
    auth: { autoRefreshToken: false, persistSession: false },
  });
  let callerUser = null as null | { id: string };
  let callerErrorMsg = "";
  try {
    const { data: callerData, error: callerError } = await callerClient.auth.getUser(accessToken || undefined);
    if (callerError) callerErrorMsg = callerError.message;
    callerUser = callerData?.user ?? null;
  } catch (e) {
    callerErrorMsg = e instanceof Error ? e.message : String(e);
  }
  if (!callerUser && accessToken) {
    // Fallback: verifikasi JWT yang sama lewat client service-role.
    try {
      const { data: viaService, error: serviceError } = await service.auth.getUser(accessToken);
      if (serviceError) callerErrorMsg = serviceError.message;
      callerUser = viaService?.user ?? null;
    } catch (e) {
      callerErrorMsg = e instanceof Error ? e.message : String(e);
    }
  }
  if (!callerUser) {
    return json({ error: "Tidak terautentikasi" + (callerErrorMsg ? ": " + callerErrorMsg : "") }, 401);
  }
  const callerData = { user: callerUser };

  const { data: callerProfile, error: callerProfileError } = await service
    .from("profiles")
    .select("id, role, status")
    .eq("id", callerData.user.id)
    .maybeSingle();
  if (callerProfileError) {
    return json({ error: "Gagal memeriksa profil pemanggil: " + callerProfileError.message }, 500);
  }
  if (!callerProfile) {
    return json({ error: "Profil akun pemanggil tidak ditemukan (user " + callerData.user.id + ")" }, 403);
  }
  if (callerProfile.status !== "aktif") {
    return json({ error: "Akun pemanggil belum aktif (status: " + callerProfile.status + ")" }, 403);
  }
  const isKetua = callerProfile.role === "ketua";
  const isAdmin = callerProfile.role === "admin" || isKetua;
  if (!isAdmin) return json({ error: "Hanya pengurus (admin/ketua) yang boleh melakukan operasi ini" }, 403);

  const body = await req.json().catch(() => ({}));
  const action = String(body.action ?? "");

  // ---------------------------------------------------------------- create
  if (action === "create") {
    const fullName = String(body.full_name ?? "").trim();
    const username = String(body.username ?? "").trim().toLowerCase();
    const phone = String(body.phone ?? "").trim();
    const password = String(body.password ?? "");
    const role = String(body.role ?? "anggota");
    const isMember = body.is_member === false ? false : true;

    if (!fullName) return json({ error: "Nama lengkap wajib diisi" }, 400);
    if (!/^[a-z0-9_.\-]{3,32}$/.test(username)) return json({ error: "Username tidak valid (3–32 karakter: huruf kecil, angka, titik, strip, underscore)" }, 400);
    if (password.length < 6) return json({ error: "Kata sandi minimal 6 karakter" }, 400);
    if (role === "admin" && !isKetua) return json({ error: "Hanya Ketua Asrama yang dapat membuat akun admin" }, 403);
    if (role !== "anggota" && role !== "admin") return json({ error: "Role tidak valid" }, 400);

    const email = `${username}@asrama.local`;
    const { data: created, error: createError } = await service.auth.admin.createUser({
      email,
      password,
      email_confirm: true,
      user_metadata: { full_name: fullName, phone, username },
    });
    if (createError) return json({ error: createError.message }, 400);

    // Trigger handle_new_user mungkin sudah membuat profil pending; naikkan menjadi aktif.
    const { data: profile, error: profileError } = await service
      .from("profiles")
      .upsert({
        id: created.user.id,
        username,
        full_name: fullName,
        phone,
        role,
        status: "aktif",
        is_member: isMember,
      }, { onConflict: "id" })
      .select()
      .single();
    if (profileError) return json({ error: profileError.message }, 400);
    return json(profile);
  }

  // ---------------------------------------------------------------- reset
  if (action === "resetPassword") {
    const userId = String(body.userId ?? "");
    const password = String(body.password ?? "");
    if (!userId) return json({ error: "userId wajib diisi" }, 400);
    if (password.length < 6) return json({ error: "Kata sandi minimal 6 karakter" }, 400);

    const { data: target } = await service
      .from("profiles")
      .select("id, role")
      .eq("id", userId)
      .single();
    if (!target) return json({ error: "Pengguna tidak ditemukan" }, 404);
    if (target.role === "ketua" && !isKetua && target.id !== callerProfile.id) {
      return json({ error: "Kata sandi Ketua hanya dapat direset oleh Ketua itu sendiri" }, 403);
    }

    const { error } = await service.auth.admin.updateUserById(userId, { password });
    if (error) return json({ error: error.message }, 400);
    return json({ ok: true });
  }

  // ---------------------------------------------------------------- delete
  if (action === "deleteUser") {
    const userId = String(body.userId ?? "");
    if (!userId) return json({ error: "userId wajib diisi" }, 400);
    if (userId === callerProfile.id) return json({ error: "Anda tidak dapat menghapus akun sendiri" }, 400);

    const { data: target } = await service
      .from("profiles")
      .select("id, role, status")
      .eq("id", userId)
      .single();
    if (!target) return json({ error: "Pengguna tidak ditemukan" }, 404);
    if (target.role === "ketua") return json({ error: "Akun Ketua Asrama tidak dapat dihapus" }, 403);
    if (target.status !== "nonaktif") {
      return json({ error: "Hanya akun NONAKTIF yang dapat dihapus permanen" }, 400);
    }

    const { error } = await service.auth.admin.deleteUser(userId);
    if (error) return json({ error: error.message }, 400);
    return json({ ok: true });
  }

  return json({ error: "Action tidak dikenal" }, 400);
});
