/* ============================================================
   Store / lapisan data
   - Mode DEMO: data di localStorage browser (untuk mencoba
     tanpa Supabase).
   - Mode SUPABASE: Auth + PostgREST + Storage, hak akses
     ditegakkan Server (RLS), bukan hanya di tampilan.
   ============================================================ */
"use strict";

window.S = {
  mode: "demo",            // "demo" | "supabase"
  sb: null,
  user: null,              // profil login (baris profiles)
  data: {
    profiles: [], rules: [], violation_types: [], violations: [], duties: [],
    activities: [], attendance: [], bill_types: [], bills: [], bill_items: [], provider_payments: [], announcements: [], qris_settings: []
  },
  credentials: {},         // hanya demo: username -> kata sandi
  page: "beranda",
  ui: {
    viewMode: "pengelola",
    memberQuery: "", memberFilter: "semua",
    violationTab: "catatan",
    billPeriod: thisPeriodSafe(), billDetailId: null, paymentTab: "tagihan",
    activityDetailId: null, dutyMineOnly: false,
    ruleQuery: "", recapPeriod: thisPeriodSafe()
  },
  loaded: false
};
function thisPeriodSafe() {
  const d = new Date();
  return d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0");
}
const TABLES = ["profiles", "rules", "violation_types", "violations", "duties", "activities", "attendance", "bill_types", "bills", "bill_items", "provider_payments", "announcements", "qris_settings"];
const DEMO_KEY = "asramaku-demo-v1";

function isSupabaseMode() { return S.mode === "supabase"; }
function isAdminRole(u) { u = u || S.user; return u && (u.role === "admin" || u.role === "ketua"); }
/* Mode tampilan: ketua/admin bisa berpindah antara mode Pengelola dan mode
   Anggota (tampilan anggota biasa). Anggota biasa selalu mode anggota.
   Ini murni mode UI — hak akses server tetap berdasarkan role asli. */
try {
  const vm = localStorage.getItem("almufidah-view-mode");
  if (vm === "pengelola" || vm === "anggota") S.ui.viewMode = vm;
} catch (e) {}
function isAdminView() {
  return isAdminRole() && S.ui.viewMode !== "anggota";
}
function setViewMode(mode) {
  S.ui.viewMode = mode;
  try { localStorage.setItem("almufidah-view-mode", mode); } catch (e) {}
}
function isKetua(u) { u = u || S.user; return u && u.role === "ketua"; }
function profileById(id) { return S.data.profiles.find(p => p.id === id) || null; }
function profileName(id) {
  const p = profileById(id);
  return p ? p.full_name : "(tidak diketahui)";
}
/* Keanggotaan asrama terpisah dari role: ketua/admin yang tinggal di asrama
   (is_member = true) tetap terdata sebagai anggota untuk tagihan, piket,
   absen, dan poin. Kolom belum ada di DB lama -> fallback ke role anggota. */
function isMemberProfile(p) {
  if (!p) return false;
  if (typeof p.is_member === "boolean") return p.is_member;
  return p.role === "anggota";
}
function activeMembers() {
  return S.data.profiles.filter(p => p.status === "aktif" && isMemberProfile(p));
}
function allActiveProfiles() {
  return S.data.profiles.filter(p => p.status === "aktif");
}

/* ---------------- Init ---------------- */
function initStore() {
  const cfg = window.APP_CONFIG || {};
  if (cfg.SUPABASE_URL && cfg.SUPABASE_ANON_KEY && window.supabase) {
    S.mode = "supabase";
    S.sb = window.supabase.createClient(cfg.SUPABASE_URL, cfg.SUPABASE_ANON_KEY);
  } else {
    S.mode = "demo";
    loadDemo();
  }
}
function loadDemo() {
  try {
    const raw = localStorage.getItem(DEMO_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      S.data = Object.assign(S.data, parsed.data || {});
      S.credentials = parsed.credentials || {};
      // Migrasi data demo lama: pembayaran kini hanya 2 jenis (BULOG & WIFI DLL).
      // Segarkan khusus data pembayaran dari seed terbaru, akun & data lain dipertahankan.
      if (!Array.isArray(S.data.bill_types) || S.data.bill_types.length !== 2) {
        const fresh = seedDemo();
        ["bill_types", "bills", "bill_items", "provider_payments"].forEach(t => { S.data[t] = fresh[t] || []; });
        persistDemo();
      }
      // Lengkapi papan pengumuman pada data demo yang dibuat sebelum fitur ini ada.
      if (!Array.isArray(S.data.announcements) || !S.data.announcements.length) {
        S.data.announcements = seedDemo().announcements || [];
        persistDemo();
      }
      return;
    }
  } catch (e) { /* abaikan, buat seed baru */ }
  const seed = seedDemo();
  S.credentials = seed.credentials || {};
  TABLES.forEach(t => { S.data[t] = seed[t] || []; });
  persistDemo();
}
function persistDemo() {
  if (S.mode !== "demo") return;
  try {
    localStorage.setItem(DEMO_KEY, JSON.stringify({ data: S.data, credentials: S.credentials }));
  } catch (e) {
    toast("Penyimpanan demo penuh. Hapus bukti foto lama melalui menu admin.", true);
  }
}
function resetDemo() {
  localStorage.removeItem(DEMO_KEY);
  loadDemo();
}

/* ---------------- Muat data ---------------- */
async function loadAll() {
  cleanupExpiredAttendancePhotos(false);
  if (S.mode === "demo") {
    S.loaded = true;
    return;
  }
  const sb = S.sb;
  const results = await Promise.all(TABLES.map(t => sb.from(t).select("*")));
  TABLES.forEach((t, i) => {
    const r = results[i];
    if (r.error) { console.warn("Gagal memuat", t, r.error); S.data[t] = S.data[t] || []; }
    else S.data[t] = r.data || [];
  });
  S.loaded = true;
}

/* Foto absen mandiri kedaluwarsa (>7 hari) dihapus, riwayat tetap.
   Mode demo: langsung dibersihkan lokal. Mode Supabase: hanya admin
   yang bisa membersihkan semua (jalankan juga Edge Function terjadwal). */
function cleanupExpiredAttendancePhotos(notify) {
  const now = new Date();
  let changed = 0;
  (S.data.attendance || []).forEach(a => {
    if (a.photo_url && a.photo_expires_at && new Date(a.photo_expires_at) < now) {
      a.photo_url = null;
      changed++;
    }
  });
  if (changed && S.mode === "demo") persistDemo();
  if (notify && changed) toast(changed + " foto absen kedaluwarsa telah dibersihkan. Riwayat absen tetap tercatat.");
  return changed;
}
async function cleanupExpiredAttendancePhotosServer() {
  if (S.mode === "demo") { cleanupExpiredAttendancePhotos(true); return; }
  // Supabase: admin memanggil Edge Function cleanup-attendance (service role)
  try {
    const { error } = await S.sb.functions.invoke("cleanup-attendance", { body: {} });
    if (error) throw error;
    await loadAll();
    toast("Pembersihan foto kedaluwarsa selesai.");
  } catch (e) {
    let detail = e.message || "";
    try {
      const ctx = e.context;
      if (ctx && typeof ctx.clone === "function") {
        const text = await ctx.clone().text();
        try { detail = (JSON.parse(text) || {}).error || detail; } catch (err) { /* pakai pesan default */ }
      }
    } catch (err) { /* abaikan */ }
    const isNotDeployed = /Failed to send a request/i.test(detail);
    toast(isNotDeployed
      ? "Edge Function cleanup-attendance belum ter-deploy. Buat fungsi bernama cleanup-attendance di dashboard Supabase lalu Deploy. Detail: " + detail
      : "Gagal membersihkan foto kedaluwarsa: " + detail, true);
  }
}

/* ---------------- CRUD generik ---------------- */
async function dbInsert(table, obj) {
  obj = Object.assign({}, obj);
  if (!obj.id) obj.id = uid();
  if (S.mode === "demo") {
    S.data[table].unshift(obj);
    persistDemo();
    return obj;
  }
  const { data, error } = await S.sb.from(table).insert(obj).select().single();
  if (error) throw new Error(error.message);
  S.data[table].unshift(data);
  return data;
}
async function dbUpdate(table, id, patch) {
  if (S.mode === "demo") {
    const row = S.data[table].find(r => r.id === id);
    if (row) Object.assign(row, patch);
    persistDemo();
    return row;
  }
  const { data, error } = await S.sb.from(table).update(patch).eq("id", id).select().single();
  if (error) throw new Error(error.message);
  const i = S.data[table].findIndex(r => r.id === id);
  if (i >= 0) S.data[table][i] = data;
  return data;
}
async function dbDelete(table, id) {
  if (S.mode === "demo") {
    S.data[table] = S.data[table].filter(r => r.id !== id);
    persistDemo();
    return;
  }
  const { error } = await S.sb.from(table).delete().eq("id", id);
  if (error) throw new Error(error.message);
  S.data[table] = S.data[table].filter(r => r.id !== id);
}
/* Upsert untuk attendance (unik per kegiatan+anggota) & bill_items */
async function dbUpsertAttendance(row) {
  const existing = S.data.attendance.find(a => a.activity_id === row.activity_id && a.member_id === row.member_id);
  if (existing) return dbUpdate("attendance", existing.id, row);
  return dbInsert("attendance", row);
}

/* ---------------- Autentikasi ---------------- */
function emailFromUsername(u) { return String(u || "").trim().toLowerCase() + "@asrama.local"; }

async function loginUser(username, password) {
  username = String(username || "").trim().toLowerCase();
  if (S.mode === "demo") {
    const prof = S.data.profiles.find(p => p.username === username);
    if (!prof) throw new Error("Username tidak ditemukan. Silakan daftar atau hubungi admin.");
    if ((S.credentials[username] || "") !== password) throw new Error("Kata sandi salah.");
    S.user = prof;
    return prof;
  }
  const { data, error } = await S.sb.auth.signInWithPassword({ email: emailFromUsername(username), password: password });
  if (error) throw new Error("Login gagal: " + error.message);
  await loadProfileForAuthUser(data.user);
  return S.user;
}
async function loadProfileForAuthUser(authUser) {
  if (!authUser) { S.user = null; return null; }
  const { data, error } = await S.sb.from("profiles").select("*").eq("id", authUser.id).single();
  if (error) {
    // Profil belum ada (mis. trigger belum jalan): buat pending dari metadata
    const meta = authUser.user_metadata || {};
    const username = (authUser.email || "").split("@")[0];
    const prof = {
      id: authUser.id, username: username,
      full_name: meta.full_name || username, phone: meta.phone || "",
      role: "anggota", status: "pending", created_at: nowISO()
    };
    const { data: ins } = await S.sb.from("profiles").insert(prof).select().single();
    S.user = ins || prof;
    return S.user;
  }
  S.user = data;
  return data;
}
async function registerUser(payload) {
  // payload: full_name, username, phone, password
  const username = String(payload.username || "").trim().toLowerCase();
  if (S.mode === "demo") {
    if (S.data.profiles.some(p => p.username === username)) throw new Error("Username sudah dipakai. Pilih username lain.");
    if (!payload.password || payload.password.length < 6) throw new Error("Kata sandi minimal 6 karakter.");
    const prof = {
      id: uid(), username: username, full_name: payload.full_name,
      phone: payload.phone || "", role: "anggota", status: "pending", is_member: true, created_at: nowISO()
    };
    S.data.profiles.unshift(prof);
    S.credentials[username] = payload.password;
    persistDemo();
    return prof;
  }
  const { data, error } = await S.sb.auth.signUp({
    email: emailFromUsername(username),
    password: payload.password,
    options: { data: { full_name: payload.full_name, phone: payload.phone, username: username } }
  });
  if (error) throw new Error(error.message);
  // Profil pending dibuat otomatis oleh trigger handle_new_user di Supabase.
  // Bila sesi langsung aktif (konfirmasi email nonaktif), lengkapi profil:
  if (data.user && data.session) {
    await S.sb.from("profiles").upsert({
      id: data.user.id, username: username, full_name: payload.full_name,
      phone: payload.phone || "", role: "anggota", status: "pending"
    });
  }
  return true;
}
async function logoutUser() {
  if (S.mode === "supabase") { try { await S.sb.auth.signOut(); } catch (e) {} }
  S.user = null;
  S.loaded = false;
}
async function restoreSession() {
  if (S.mode !== "supabase") return null;
  const { data } = await S.sb.auth.getSession();
  if (data && data.session) {
    await loadProfileForAuthUser(data.session.user);
    return S.user;
  }
  return null;
}
async function changeOwnPassword(oldPass, newPass) {
  if (S.mode === "demo") {
    const expected = S.credentials[S.user.username];
    if (oldPass && expected && oldPass !== expected) throw new Error("Kata sandi lama salah.");
    S.credentials[S.user.username] = newPass;
    persistDemo();
    return;
  }
  const { error } = await S.sb.auth.updateUser({ password: newPass });
  if (error) throw new Error(error.message);
}

/* ---------------- Operasi admin khusus user ----------------
   Demo: langsung di localStorage.
   Supabase: memanggil Edge Function admin-users (service role),
   lihat supabase/functions/admin-users/index.ts              */
/* Panggil Edge Function dan tampilkan alasan asli dari server bila ditolak,
   bukan hanya pesan generik "non-2xx status code". */
async function invokeAdminUsers(body) {
  const { data, error } = await S.sb.functions.invoke("admin-users", { body: body });
  if (!error) return data;
  let detail = "";
  try {
    const ctx = error.context;
    if (ctx && typeof ctx.clone === "function") {
      const text = await ctx.clone().text();
      try { detail = (JSON.parse(text) || {}).error || text; } catch (e) { detail = text; }
    }
  } catch (e) { /* abaikan, pakai pesan default */ }
  throw new Error(detail || error.message);
}
async function adminCreateMember(payload) {
  // payload: full_name, username, phone, password, role
  if (S.mode === "demo") {
    const username = String(payload.username).trim().toLowerCase();
    if (S.data.profiles.some(p => p.username === username)) throw new Error("Username sudah dipakai.");
    const prof = {
      id: uid(), username: username, full_name: payload.full_name,
      phone: payload.phone || "", role: payload.role || "anggota", status: "aktif",
      is_member: payload.is_member !== false, created_at: nowISO()
    };
    S.data.profiles.unshift(prof);
    S.credentials[username] = payload.password;
    persistDemo();
    return prof;
  }
  let data;
  try {
    data = await invokeAdminUsers({ action: "create", full_name: payload.full_name, username: payload.username, phone: payload.phone, password: payload.password, role: payload.role || "anggota", is_member: payload.is_member !== false });
  } catch (e) {
    throw new Error("Gagal menambah anggota: " + e.message);
  }
  await loadAll();
  return data;
}
async function adminResetPassword(profileId, newPassword) {
  const target = profileById(profileId);
  if (S.mode === "demo") {
    S.credentials[target.username] = newPassword;
    persistDemo();
    return;
  }
  try {
    await invokeAdminUsers({ action: "resetPassword", userId: profileId, password: newPassword });
  } catch (e) {
    throw new Error("Gagal mereset kata sandi: " + e.message);
  }
}
async function adminDeleteAuthUser(profileId) {
  if (S.mode === "demo") {
    const target = profileById(profileId);
    if (target) delete S.credentials[target.username];
    S.data.profiles = S.data.profiles.filter(p => p.id !== profileId);
    persistDemo();
    return;
  }
  try {
    await invokeAdminUsers({ action: "deleteUser", userId: profileId });
  } catch (e) {
    throw new Error("Gagal menghapus akun: " + e.message);
  }
  await loadAll();
}

/* ---------------- Berkas (Storage privat) ---------------- */
async function uploadPaymentProof(file, itemId) {
  // kembalikan referensi: dataURL (demo) atau path storage (supabase)
  if (S.mode === "demo") return fileToDataURL(file);
  const ext = (file.name.split(".").pop() || "jpg").toLowerCase();
  const path = S.user.id + "/billitem-" + itemId + "-" + Date.now() + "." + ext;
  const { error } = await S.sb.storage.from("payment-proofs").upload(path, file, { contentType: file.type, upsert: false });
  if (error) throw new Error(error.message);
  return path;
}
async function uploadProviderReceipt(file) {
  if (S.mode === "demo") return fileToDataURL(file);
  const ext = (file.name.split(".").pop() || "jpg").toLowerCase();
  const path = S.user.id + "/receipt-" + Date.now() + "." + ext;
  const { error } = await S.sb.storage.from("provider-receipts").upload(path, file, { contentType: file.type, upsert: false });
  if (error) throw new Error(error.message);
  return path;
}
async function uploadQrisImage(file, billTypeId) {
  if (S.mode === "demo") return fileToDataURL(file);
  const ext = (file.name.split(".").pop() || "png").toLowerCase();
  const path = S.user.id + "/qris-" + billTypeId + "-" + Date.now() + "." + ext;
  const { error } = await S.sb.storage.from("qris-images").upload(path, file, { contentType: file.type, upsert: false });
  if (error) throw new Error(error.message);
  return path;
}
async function uploadAttendancePhoto(dataUrlOrBlob, activityId) {
  if (S.mode === "demo") {
    if (typeof dataUrlOrBlob === "string") return dataUrlOrBlob;
    return await blobToDataURL(dataUrlOrBlob);
  }
  let blob = dataUrlOrBlob;
  if (typeof dataUrlOrBlob === "string") {
    const res = await fetch(dataUrlOrBlob);
    blob = await res.blob();
  }
  const path = S.user.id + "/activity-" + activityId + "-" + Date.now() + ".jpg";
  const { error } = await S.sb.storage.from("attendance-photos").upload(path, blob, { contentType: "image/jpeg", upsert: false });
  if (error) throw new Error(error.message);
  return path;
}
function blobToDataURL(blob) {
  return new Promise((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve(r.result);
    r.onerror = reject;
    r.readAsDataURL(blob);
  });
}
async function deleteStoredFile(ref, bucket) {
  if (!ref) return;
  if (S.mode === "demo") return; // cukup kosongkan referensi
  if (String(ref).startsWith("data:")) return;
  try { await S.sb.storage.from(bucket).remove([ref]); } catch (e) { console.warn(e); }
}
async function getSignedUrl(ref, bucket) {
  if (!ref) return "";
  if (S.mode === "demo") return ref;
  if (String(ref).startsWith("data:")) return ref;
  const { data, error } = await S.sb.storage.from(bucket).createSignedUrl(ref, 3600);
  if (error) throw new Error(error.message);
  return data.signedUrl;
}
