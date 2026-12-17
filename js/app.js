/* ============================================================
   AL-MUFIDAH — aplikasi utama: auth, layout, router, dan
   halaman Beranda / Anggota / Aturan / Pelanggaran.
   Halaman Piket / Absen / Pembayaran ada di js/pages2.js
   ============================================================ */
"use strict";

/* ---------------- Pembantu tampilan bersama ---------------- */
function avatarHtml(p, cls) {
  if (!p) return '<div class="avatar soft ' + (cls || "") + '">?</div>';
  const pine = (p.role === "ketua" || p.role === "admin") ? " pine" : "";
  return '<div class="avatar' + pine + " " + (cls || "") + '">' + esc(initials(p.full_name)) + "</div>";
}
function statCard(label, value, note, cls) {
  return '<div class="stat-card ' + (cls || "") + '"><div class="label">' + esc(label) +
    '</div><div class="value">' + value + '</div>' + (note ? '<div class="note">' + note + "</div>" : "") + "</div>";
}
function emptyState(icon, title, desc, actionHtml) {
  return '<div class="card empty-state"><span class="ic">' + icon + "</span><h3>" + esc(title) +
    "</h3><p>" + esc(desc || "") + "</p>" + (actionHtml || "") + "</div>";
}
function memberOptions(selectedId, includeAllLabel) {
  let h = "";
  if (includeAllLabel) h += '<option value="">' + esc(includeAllLabel) + "</option>";
  activeMembers().forEach(p => {
    h += '<option value="' + p.id + '"' + (p.id === selectedId ? " selected" : "") + ">" +
      esc(p.full_name) + " (" + esc(p.username) + ")</option>";
  });
  return h;
}
function pointsMap() {
  const map = {};
  (S.data.violations || []).forEach(v => {
    if (v.member_id) map[v.member_id] = (map[v.member_id] || 0) + (Number(v.points) || 0);
  });
  return map;
}
function myPoints() {
  return (S.data.violations || []).filter(v => v.member_id === S.user.id)
    .reduce((s, v) => s + (Number(v.points) || 0), 0);
}
function billById(id) { return (S.data.bills || []).find(b => b.id === id) || null; }
function billTypeById(id) { return (S.data.bill_types || []).find(b => b.id === id) || null; }
function billTypeName(id) { const t = billTypeById(id); return t ? t.name : "-"; }
function itemIsOverdue(item) {
  const b = billById(item.bill_id);
  if (!b) return false;
  return (item.status === "belum_bayar" || item.status === "ditolak") && isPast(b.due_date);
}
function attendanceRecapFor(memberId) {
  const pastActs = (S.data.activities || []).filter(a => String(a.activity_date).slice(0, 10) <= todayISO());
  const ids = new Set(pastActs.map(a => a.id));
  const recs = (S.data.attendance || []).filter(a => a.member_id === memberId && ids.has(a.activity_id));
  const c = { total: pastActs.length, hadir: 0, izin: 0, sakit: 0, alpa: 0, belum: 0 };
  recs.forEach(r => { if (c[r.status] !== undefined) c[r.status]++; });
  c.belum = Math.max(0, c.total - recs.length);
  c.persen = c.total ? Math.round((c.hadir / c.total) * 100) : 0;
  return c;
}
function billsForPeriod(period) {
  return (S.data.bills || []).filter(b => b.period === period);
}
/* Rekap satu bulan dari data yang termuat.
   Untuk anggota di mode Supabase, RLS hanya memberi item milik sendiri,
   sehingga total transparansi diambil lewat RPC monthly_recap. */
async function getRecap(period) {
  if (isSupabaseMode() && !isAdminRole()) {
    try {
      const { data, error } = await S.sb.rpc("monthly_recap", { p_period: period });
      if (!error && data) return normalizeRecap(data);
    } catch (e) { /* jatuh ke hitungan lokal */ }
  }
  return computeRecap(period);
}
function normalizeRecap(d) {
  return {
    totalTagihan: Number(d.total_tagihan || 0),
    terkumpul: Number(d.terkumpul || 0),
    menunggu: Number(d.menunggu || 0),
    belum: Number(d.belum_bayar || 0),
    dibebaskan: Number(d.dibebaskan || 0),
    disetor: Number(d.sudah_disetor || 0),
    saldoKas: Number(d.saldo_kas || 0),
    jumlahTagihan: Number(d.jumlah_tagihan || 0)
  };
}
function computeRecap(period) {
  const bills = billsForPeriod(period);
  const billIds = new Set(bills.map(b => b.id));
  const items = (S.data.bill_items || []).filter(i => billIds.has(i.bill_id));
  const disetor = (S.data.provider_payments || []).filter(p => billIds.has(p.bill_id))
    .reduce((s, p) => s + (Number(p.amount) || 0), 0);
  return {
    totalTagihan: bills.reduce((s, b) => s + (Number(b.total_amount) || 0), 0),
    terkumpul: items.filter(i => i.status === "lunas").reduce((s, i) => s + (Number(i.amount) || 0), 0),
    menunggu: items.filter(i => i.status === "menunggu").reduce((s, i) => s + (Number(i.amount) || 0), 0),
    belum: items.filter(i => i.status === "belum_bayar" || i.status === "ditolak").reduce((s, i) => s + (Number(i.amount) || 0), 0),
    dibebaskan: items.filter(i => i.status === "bebas").reduce((s, i) => s + (Number(i.amount) || 0), 0),
    disetor: disetor,
    saldoKas: bills.reduce((s, b) => s + (Number(b.rounding_surplus) || 0), 0),
    jumlahTagihan: bills.length
  };
}
function waLink(phone) {
  let p = String(phone || "").replace(/[^\d]/g, "");
  if (!p) return "";
  if (p.startsWith("0")) p = "62" + p.slice(1);
  return "https://wa.me/" + p;
}

/* ---------------- Papan peringatan: 5 poin terbanyak ---------------- */
function top5ByPoints() {
  const pmap = pointsMap();
  return activeMembers()
    .map(p => ({ profile: p, points: pmap[p.id] || 0 }))
    .filter(x => x.points > 0)
    .sort((a, b) => b.points - a.points || a.profile.full_name.localeCompare(b.profile.full_name))
    .slice(0, 5);
}
function warningBoardHtml() {
  const top = top5ByPoints();
  let rows = "";
  for (let i = 0; i < 5; i++) {
    const t = top[i];
    if (t) {
      rows += '<div class="wb-row"><div class="wb-rank">' + (i + 1) + "</div>" + avatarHtml(t.profile, "sm") +
        '<div class="flex-1" style="min-width:0"><div class="row-title">' + esc(t.profile.full_name) + "</div></div>" +
        '<span class="badge b-red no-dot" style="font-size:12.5px;padding:6px 11px">' + fmtNum(t.points) + " poin</span></div>";
    } else {
      rows += '<div class="wb-row empty"><div class="wb-rank">' + (i + 1) + '</div><div class="small">— belum ada anggota di peringkat ini —</div></div>';
    }
  }
  return '<div class="warn-board"><div class="flex gap-12" style="align-items:flex-start">' +
    '<span style="font-size:30px;line-height:1">⚠️</span>' +
    '<div><div class="wb-title">Papan Peringatan Poin Pelanggaran</div>' +
    '<p class="wb-text"><b>5 anggota dengan poin pelanggaran terbanyak wajib piket membersihkan asrama sesuai kesepakatan.</b><br>Mari bersama-sama menjaga ketertiban agar nama kita tidak berada di papan ini.</p></div></div>' +
    '<div class="mt-12">' + rows + "</div></div>";
}

/* ---------------- Pengumuman + popup saat masuk ---------------- */
function activeAnnouncements() {
  return (S.data.announcements || []).filter(a => a.is_active).slice()
    .sort((a, b) => String(b.created_at || "").localeCompare(String(a.created_at || "")));
}
function announcementFingerprint(a) {
  return a.id + "|" + (a.updated_at || a.created_at || "");
}
function maybeShowAnnouncementPopup() {
  if (!S.user || S.user.status !== "aktif") return;
  const list = activeAnnouncements();
  if (!list.length) return;
  const ann = list[0];
  let seen = null;
  try { seen = localStorage.getItem("almufidah-announcement-seen"); } catch (e) {}
  if (seen === announcementFingerprint(ann)) return;
  setTimeout(() => openAnnouncementPopup(ann), 450);
}
function openAnnouncementPopup(ann) {
  openModal(
    '<button type="button" class="announcement-close" data-action="announcement-close" aria-label="Tutup pengumuman">✕</button>' +
    '<span class="announcement-icon">📢</span>' +
    '<div class="announcement-date">Pengumuman • ' + esc(fmtDate(ann.created_at)) + "</div>" +
    '<h3 style="font-size:21px;margin-top:6px;padding-right:52px">' + esc(ann.title) + "</h3>" +
    '<div class="announcement-body">' + esc(ann.content) + "</div>" +
    '<button type="button" class="btn btn-primary btn-block mt-16" data-action="announcement-close">Mengerti, Tutup</button>'
  );
  const overlay = document.getElementById("modal-root");
  if (overlay) {
    overlay.classList.add("centered");
    const sheet = overlay.querySelector(".modal-sheet");
    if (sheet) sheet.classList.add("announcement-sheet");
  }
}
function closeAnnouncementPopup() {
  const list = activeAnnouncements();
  if (list.length) {
    try { localStorage.setItem("almufidah-announcement-seen", announcementFingerprint(list[0])); } catch (e) {}
  }
  closeModal();
}
function renderPengumuman() {
  const admin = isAdminView();
  const all = (S.data.announcements || []).slice().sort((a, b) => String(b.created_at || "").localeCompare(String(a.created_at || "")));
  const list = admin ? all : all.filter(a => a.is_active);
  let h = pageHead("Papan Pengumuman", admin ? "Kelola pengumuman yang tampil sebagai popup saat anggota masuk" : "Pengumuman resmi dari pengurus asrama");
  h += '<div class="card mt-16" style="border:1.5px solid var(--gold-2);background:linear-gradient(180deg,#FFFDF4,#fff)">' +
    '<div class="flex gap-12" style="align-items:flex-start"><span style="font-size:26px">📢</span>' +
    '<div><b>Popup saat masuk web</b><div class="small muted mt-8">Pengumuman aktif terbaru akan tampil otomatis sebagai popup setiap ada pengumuman baru, dan dapat ditutup dengan tanda ✕.</div></div></div></div>';
  if (!list.length) h += emptyState("📢", "Belum ada pengumuman", admin ? "Tambahkan pengumuman pertama dengan tombol + di bawah." : "Pengumuman dari pengurus akan tampil di sini.");
  else h += list.map(a =>
    '<div class="card"><div class="flex" style="align-items:flex-start;gap:10px"><div class="flex-1" style="min-width:0">' +
    '<div style="font-weight:800;font-size:16px;color:var(--ink)">' + esc(a.title) + "</div>" +
    '<div class="tiny muted">' + esc(fmtDate(a.created_at)) + "</div></div>" +
    (a.is_active ? '<span class="badge b-green">Aktif · tampil popup</span>' : '<span class="badge b-gray">Nonaktif</span>') +
    "</div>" +
    '<p style="white-space:pre-line;font-size:13.5px;color:#3D4A43;margin-top:10px">' + esc(a.content) + "</p>" +
    (admin ? '<div class="flex gap-8 wrap mt-12">' +
      '<button class="btn btn-ghost btn-sm" data-action="announcement-edit" data-id="' + a.id + '">✎ Ubah</button>' +
      '<button class="btn btn-soft btn-sm" data-action="announcement-toggle" data-id="' + a.id + '">' + (a.is_active ? "Nonaktifkan" : "Aktifkan") + "</button>" +
      '<button class="btn btn-danger btn-sm" data-action="announcement-delete" data-id="' + a.id + '">Hapus</button></div>' : "") +
    "</div>"
  ).join("");
  if (admin) h += '<button class="fab" data-action="announcement-add" aria-label="Tambah pengumuman">＋</button>';
  return h;
}
function openAnnouncementForm(ann) {
  const a = ann || { title: "", content: "", is_active: true };
  openModal(
    sheetHead(ann ? "Ubah Pengumuman" : "Tambah Pengumuman", "Pengumuman aktif akan muncul sebagai popup saat pengguna masuk") +
    '<form data-form="announcement-save"><input type="hidden" name="id" value="' + (ann ? ann.id : "") + '">' +
      '<div class="field"><label>Judul</label><input class="input" name="title" required value="' + esc(a.title) + '" placeholder="cth. Kerja Bakti Minggu Pagi"></div>' +
      '<div class="field"><label>Isi Pengumuman</label><textarea class="input" name="content" required placeholder="Tuliskan pengumuman untuk seluruh anggota…">' + esc(a.content) + "</textarea></div>" +
      '<label class="check-row"><input type="checkbox" name="is_active" ' + (a.is_active ? "checked" : "") + "> Tampilkan sebagai popup saat masuk web</label>" +
      '<button class="btn btn-primary btn-block" type="submit">' + (ann ? "Simpan Perubahan" : "Terbitkan Pengumuman") + "</button></form>"
  );
}

/* ---------------- Router & layout ---------------- */
const ADMIN_PAGES = [
  { id: "beranda", label: "Beranda", icon: "🏠" },
  { id: "anggota", label: "Anggota", icon: "👥" },
  { id: "aturan", label: "Aturan", icon: "📜" },
  { id: "pelanggaran", label: "Pelanggaran", icon: "⚠️" },
  { id: "piket", label: "Piket", icon: "🧹" },
  { id: "absen", label: "Absen", icon: "✅" },
  { id: "pembayaran", label: "Pembayaran", icon: "💳" },
  { id: "pengumuman", label: "Pengumuman", icon: "📢" }
];
const MEMBER_PAGES = [
  { id: "beranda", label: "Beranda", icon: "🏠" },
  { id: "aturan", label: "Aturan", icon: "📜" },
  { id: "pelanggaran", label: "Pelanggaran", icon: "⚠️" },
  { id: "piket", label: "Piket", icon: "🧹" },
  { id: "absen", label: "Absen", icon: "✅" },
  { id: "pembayaran", label: "Pembayaran", icon: "💳" },
  { id: "pengumuman", label: "Pengumuman", icon: "📢" },
  { id: "ganti-sandi", label: "Ganti Kata Sandi", icon: "🔒" }
];
function allowedPages() {
  return isAdminView() ? ADMIN_PAGES : MEMBER_PAGES;
}
function canAccess(page) {
  if (page === "panduan" || page === "ganti-sandi") return true;
  return allowedPages().some(p => p.id === page);
}
function pendingCount() {
  return (S.data.profiles || []).filter(p => p.status === "pending").length;
}
function waitingVerificationCount() {
  if (!isAdminRole()) return 0;
  return (S.data.bill_items || []).filter(i => i.status === "menunggu").length;
}
function myUnpaidCount() {
  if (!S.user) return 0;
  return (S.data.bill_items || []).filter(i => i.member_id === S.user.id && (i.status === "belum_bayar" || i.status === "ditolak")).length;
}
function navigate(page) {
  if (!canAccess(page)) page = "beranda";
  S.page = page;
  if (location.hash !== "#/" + page) history.replaceState(null, "", "#/" + page);
  renderPage();
  window.scrollTo({ top: 0 });
}
function renderApp() {
  const root = document.getElementById("root");
  const pages = allowedPages();
  const u = S.user;
  root.innerHTML =
    '<header class="topbar"><div class="topbar-inner">' +
      '<div class="brand-mark">AM</div>' +
      '<div><div class="app-name">AL-MUFIDAH</div><div class="app-sub">Monitoring Asrama</div></div>' +
      '<div class="spacer"></div>' +
      '<span class="badge b-gold no-dot hidden-sm" style="margin-right:2px">' + esc(roleLabel(u.role)) + "</span>" +
      avatarHtml(u) +
      '<button class="btn-icon" data-action="open-menu" aria-label="Menu" style="background:rgba(255,255,255,.10);border-color:rgba(255,255,255,.25);color:#fff">☰</button>' +
    "</div>" +
    (isAdminRole()
      ? '<div class="mode-switch" role="tablist" aria-label="Mode tampilan">' +
          '<button type="button" data-action="mode-switch" data-mode="pengelola" class="' + (isAdminView() ? "active" : "") + '">🛡️ Pengelola</button>' +
          '<button type="button" data-action="mode-switch" data-mode="anggota" class="' + (!isAdminView() ? "active" : "") + '">🙋 Anggota</button>' +
        "</div>"
      : "") +
    "</header>" +
    '<nav class="desktop-nav" id="desktop-nav">' +
      pages.map(p => '<button data-action="nav" data-page="' + p.id + '">' + p.icon + " " + esc(p.label) + "</button>").join("") +
    "</nav>" +
    '<main class="page" id="page-main"></main>' +
    '<nav class="bottom-nav" id="bottom-nav"></nav>';
  renderBottomNav();
  syncNavActive();
  renderPage();
  maybeShowAnnouncementPopup();
}
function renderBottomNav() {
  const nav = document.getElementById("bottom-nav");
  if (!nav || !S.user) return;
  const admin = isAdminView();
  const items = admin
    ? [
        { id: "beranda", label: "Beranda", icon: "🏠" },
        { id: "piket", label: "Piket", icon: "🧹" },
        { id: "absen", label: "Absen", icon: "✅" },
        { id: "pembayaran", label: "Bayar", icon: "💳", badge: waitingVerificationCount() }
      ]
    : [
        { id: "beranda", label: "Beranda", icon: "🏠" },
        { id: "piket", label: "Piket", icon: "🧹" },
        { id: "absen", label: "Absen", icon: "✅" },
        { id: "pembayaran", label: "Bayar", icon: "💳", badge: myUnpaidCount() }
      ];
  nav.innerHTML = items.map(i =>
    '<button data-action="nav" data-page="' + i.id + '" class="' + (S.page === i.id ? "active" : "") + '">' +
      '<span class="ic">' + i.icon + "</span>" + esc(i.label) +
      (i.badge ? '<span class="nav-badge">' + i.badge + "</span>" : "") +
    "</button>"
  ).join("") +
  '<button data-action="open-menu" class="' + (S.page === "menu" ? "active" : "") + '"><span class="ic">☰</span>Lainnya</button>';
}
function syncNavActive() {
  document.querySelectorAll("#desktop-nav button").forEach(b => {
    b.classList.toggle("active", b.dataset.page === S.page);
  });
  renderBottomNav();
}
async function renderPage() {
  const main = document.getElementById("page-main");
  if (!main) return;
  syncNavActive();
  let html = "";
  try {
    switch (S.page) {
      case "beranda": html = await renderBeranda(); break;
      case "anggota": html = renderAnggota(); break;
      case "aturan": html = renderAturan(); break;
      case "pelanggaran": html = renderPelanggaran(); break;
      case "piket": html = renderPiket(); break;
      case "absen": html = renderAbsen(); break;
      case "pembayaran": html = await renderPembayaran(); break;
      case "pengumuman": html = renderPengumuman(); break;
      case "ganti-sandi": html = renderGantiSandi(); break;
      case "panduan": html = renderPanduan(); break;
      default: html = await renderBeranda();
    }
  } catch (e) {
    console.error(e);
    html = emptyState("⚠️", "Terjadi kesalahan", e.message || "Silakan muat ulang halaman.");
  }
  main.innerHTML = html;
  if (window.afterRenderPage) { try { window.afterRenderPage(); } catch (e) { console.error(e); } }
}
function pageHead(title, sub) {
  return '<div class="eyebrow">AL-MUFIDAH</div><h1 class="page-title">' + esc(title) + "</h1>" +
    (sub ? '<p class="page-sub">' + esc(sub) + "</p>" : "");
}

/* ---------------- Layar masuk / daftar ---------------- */
let authTab = "masuk";
function renderAuth() {
  const root = document.getElementById("root");
  const demo = S.mode === "demo";
  const demoBtn = (u, label) =>
    '<button type="button" class="chip" data-action="demo-login" data-user="' + u + '">' + esc(label) + "</button>";
  root.innerHTML =
    '<div class="auth-wrap">' +
      '<div class="auth-hero"><div class="brand-mark">AM</div>' +
        "<h1>Monitoring Asrama</h1>" +
        "<p>Satu aplikasi untuk anggota, piket, absensi, pelanggaran poin, dan pembayaran iuran asrama — transparan dan nyaman dipakai dari HP.</p>" +
      "</div>" +
      '<div class="auth-card">' +
        '<div class="auth-tabs">' +
          '<button type="button" data-action="auth-tab" data-tab="masuk" class="' + (authTab === "masuk" ? "active" : "") + '">Masuk</button>' +
          '<button type="button" data-action="auth-tab" data-tab="daftar" class="' + (authTab === "daftar" ? "active" : "") + '">Daftar Baru</button>' +
        "</div>" +
        (authTab === "masuk"
          ? '<form data-form="login">' +
              '<div class="field"><label for="login-username">Username</label>' +
                '<input class="input" id="login-username" name="username" required autocomplete="username" placeholder="cth. budi" autocapitalize="none"></div>' +
              '<div class="field"><label for="login-password">Kata Sandi</label>' +
                '<input class="input" type="password" id="login-password" name="password" required autocomplete="current-password" placeholder="••••••••"></div>' +
              '<button class="btn btn-primary btn-block" type="submit">Masuk ke AL-MUFIDAH</button>' +
              '<p class="hint center mt-12 small muted">Username dipetakan otomatis ke email internal <span class="nowrap">username@asrama.local</span></p>' +
            "</form>"
          : '<form data-form="register">' +
              '<div class="field"><label for="reg-name">Nama Lengkap</label>' +
                '<input class="input" id="reg-name" name="full_name" required autocomplete="name" placeholder="Nama sesuai KTP/kartu anggota"></div>' +
              '<div class="field"><label for="reg-username">Username</label>' +
                '<input class="input" id="reg-username" name="username" required autocomplete="username" placeholder="huruf kecil, tanpa spasi" autocapitalize="none">' +
                '<p class="hint">Akun Anda berstatus <b>menunggu konfirmasi</b> ketua/admin sebelum dapat digunakan.</p></div>' +
              '<div class="field"><label for="reg-phone">No. HP / WhatsApp</label>' +
                '<input class="input" id="reg-phone" name="phone" inputmode="tel" placeholder="08xxxxxxxxxx"></div>' +
              '<div class="field"><label for="reg-password">Kata Sandi</label>' +
                '<input class="input" type="password" id="reg-password" name="password" required minlength="6" autocomplete="new-password" placeholder="Minimal 6 karakter"></div>' +
              '<button class="btn btn-gold btn-block" type="submit">Daftar &amp; Minta Konfirmasi</button>' +
            "</form>") +
        (demo
          ? '<div class="demo-box"><p><b>Mode Demo</b> — data contoh tersimpan di browser ini. Ketuk untuk masuk cepat:</p>' +
              '<div class="demo-quick">' +
                demoBtn("ketua", "👑 Ketua") + demoBtn("admin", "🛡️ Admin") + demoBtn("budi", "🙋 Anggota (Budi)") + demoBtn("siti", "🙋 Anggota (Siti)") +
              "</div>" +
              '<p class="mt-8 tiny">Kata sandi demo: ketua123 / admin123 / anggota123. Hubungkan Supabase dari <b>supabase-config.js</b> untuk data nyata (lihat README.md).</p></div>'
          : '<p class="small muted center mt-16">Belum punya akun? Daftar mandiri, lalu tunggu konfirmasi ketua/admin.</p>') +
      "</div>" +
      '<p class="center small muted" style="padding:20px">AL-MUFIDAH • Aman, transparan, dan tertib bersama.</p>' +
    "</div>";
}
function renderBlocked(title, desc) {
  document.getElementById("root").innerHTML =
    '<div class="auth-wrap"><div class="auth-hero"><div class="brand-mark">AM</div><h1>' + esc(title) + "</h1><p>" + esc(desc) + "</p></div>" +
    '<div class="auth-card center"><div style="font-size:44px">⏳</div>' +
    '<h3 class="mt-12">' + esc(title) + "</h3><p class=\"muted mt-8\" style=\"font-size:13.5px\">" + esc(desc) + "</p>" +
    '<button class="btn btn-ghost btn-block mt-16" data-action="logout">Keluar</button></div></div>';
}

/* ---------------- Menu (drawer) ---------------- */
function openMenu() {
  const u = S.user;
  const rows = allowedPages().map(p =>
    '<button data-action="nav-close" data-page="' + p.id + '"><span class="ic">' + p.icon + "</span>" + esc(p.label) +
    (p.id === "anggota" && pendingCount() ? '<span class="badge b-amber no-dot" style="margin-left:6px">' + pendingCount() + " pending</span>" : "") +
    '<span class="chev">›</span></button>'
  ).join("");
  const extra =
    (isAdminView() ? '<button data-action="nav-close" data-page="ganti-sandi"><span class="ic">🔒</span>Ganti Kata Sandi<span class="chev">›</span></button>' : "") +
    '<button data-action="nav-close" data-page="panduan"><span class="ic">🧭</span>Panduan &amp; Bantuan<span class="chev">›</span></button>';
  openModal(
    '<div class="flex" style="align-items:center;gap:12px;margin-bottom:6px">' + avatarHtml(u, "lg") +
      '<div style="min-width:0"><div style="font-weight:800;font-size:17px" class="nowrap">' + esc(u.full_name) + "</div>" +
      '<div class="small muted">@' + esc(u.username) + " • " + esc(roleLabel(u.role)) + "</div>" +
      '<div class="mt-8">' + statusProfileBadge(u.status) + (S.mode === "demo" ? ' <span class="badge b-gold no-dot">Mode Demo</span>' : ' <span class="badge b-green no-dot">Supabase</span>') + "</div></div></div>" +
    '<div class="divider"></div><div class="menu-list">' + rows + extra + "</div>" +
    '<div class="divider"></div>' +
    '<button class="btn btn-ghost btn-block" data-action="logout">🚪 Keluar dari Aplikasi</button>' +
    (S.mode === "demo" ? '<button class="btn btn-danger btn-block mt-8" data-action="reset-demo">↺ Atur Ulang Data Demo</button>' : "")
  );
}

/* ============================================================
   BERANDA
   ============================================================ */
function dutiesTodayList() {
  const dow = todayDow();
  return (S.data.duties || []).filter(d => Number(d.day_of_week) === dow);
}
function dutiesTodayHtml() {
  const list = dutiesTodayList();
  if (!list.length) return '<p class="muted small">Tidak ada piket hari ini. Jadwal diatur oleh admin.</p>';
  return list.map(d => {
    const m = profileById(d.member_id);
    const mine = S.user && d.member_id === S.user.id;
    return '<div class="row-item' + (mine ? " mine-row" : "") + '" style="padding-top:8px;padding-bottom:8px">' +
      avatarHtml(m, "sm") +
      '<div class="row-main"><div class="row-title">' + esc(d.task) + "</div>" +
      '<div class="row-sub">' + esc(m ? m.full_name : "Belum ditentukan") + (mine ? " • <b style='color:var(--pine)'>Piket saya hari ini</b>" : "") + "</div></div>" +
      (mine ? '<span class="badge b-pine no-dot">SAYA</span>' : "") + "</div>";
  }).join("");
}
async function renderBeranda() {
  const u = S.user;
  const dow = todayDow();
  let h = '<div class="hero-card"><div class="eyebrow" style="color:#D8C58C">' + esc(salamWaktu()) + '</div>' +
    "<h2>" + esc(u.full_name.split(" ")[0]) + "</h2>" +
    '<div class="date">' + esc(dayNameLong(todayISO())) + " • " + esc(fmtDate(todayISO())) + " • " + esc(roleLabel(u.role)) + "</div></div>";

  if (isAdminView()) {
    const recap = await getRecap(thisPeriod());
    const menunggu = (S.data.bill_items || []).filter(i => i.status === "menunggu");
    const arrears = (S.data.bill_items || []).filter(i => itemIsOverdue(i));
    const bulanIni = (S.data.violations || []).filter(v => String(v.violation_date).slice(0, 7) === thisPeriod()).length;
    h += '<div class="stat-grid">' +
      statCard("Anggota Aktif", fmtNum(activeMembers().length), "penghuni berstatus anggota", "") +
      statCard("Menunggu Verifikasi", fmtNum(menunggu.length), menunggu.length ? "bukti bayar perlu dicek" : "tidak ada antrean", menunggu.length ? "gold" : "") +
      statCard("Tunggakan Jatuh Tempo", fmtNum(arrears.length), arrears.length ? "tagihan lewat jatuh tempo" : "semua tepat waktu", arrears.length ? "danger" : "") +
      statCard("Saldo Kas " + BULAN[new Date().getMonth()].slice(0, 3), fmtRp(recap.saldoKas), "dari pembulatan iuran", "") +
    "</div>";

    if (pendingCount()) {
      h += '<div class="card mt-16" style="border:1.5px solid #EAD9A8;background:#FFFBEC"><div class="flex" style="align-items:center;gap:10px">' +
        '<span style="font-size:22px">🆕</span><div class="flex-1"><b>' + pendingCount() + ' pendaftar menunggu konfirmasi</b>' +
        '<div class="small muted">Setujui atau tolak pendaftaran baru di halaman Anggota.</div></div>' +
        '<button class="btn btn-gold btn-sm" data-action="nav" data-page="anggota">Tinjau</button></div></div>';
    }

    h += '<div class="section-head"><div><h2>Pembayaran Menunggu Verifikasi 🔎</h2><div class="sub">Bukti transfer yang perlu disetujui / ditolak</div></div>' +
      '<button class="btn btn-ghost btn-sm" data-action="nav" data-page="pembayaran">Semua</button></div>';
    if (!menunggu.length) h += emptyState("✅", "Tidak ada antrean", "Semua bukti bayar anggota sudah terverifikasi.");
    else {
      h += '<div class="card">' + menunggu.slice(0, 5).map(i => {
        const m = profileById(i.member_id); const b = billById(i.bill_id);
        return '<div class="row-item">' + avatarHtml(m, "sm") +
          '<div class="row-main"><div class="row-title">' + esc(m ? m.full_name : "-") + '</div>' +
          '<div class="row-sub">' + esc(billTypeName(b ? b.bill_type_id : "")) + " " + esc(b ? periodLabel(b.period) : "") + " • <b>" + fmtRpSpace(i.amount) + "</b></div></div>" +
          '<button class="btn btn-primary btn-xs" data-action="nav" data-page="pembayaran">Periksa</button></div>';
      }).join("") + "</div>";
    }

    h += '<div class="section-head"><div><h2>Piket Hari Ini 🧹</h2><div class="sub">' + esc(HARI[dow - 1]) + " • " + esc(fmtDate(todayISO())) + "</div></div>" +
      '<button class="btn btn-ghost btn-sm" data-action="nav" data-page="piket">Jadwal</button></div>' +
      '<div class="card">' + dutiesTodayHtml() + "</div>";

    h += '<div class="section-head"><div><h2>Ringkasan Bulan Ini 💳</h2><div class="sub">' + esc(periodLabel(thisPeriod())) + "</div></div></div>" +
      '<div class="card"><div class="kv"><span class="k">Total Tagihan</span><span class="v">' + fmtRpSpace(recap.totalTagihan) + '</span></div>' +
      '<div class="kv"><span class="k">Terkumpul (Lunas)</span><span class="v" style="color:var(--green)">' + fmtRpSpace(recap.terkumpul) + '</span></div>' +
      '<div class="kv"><span class="k">Belum Dibayar</span><span class="v" style="color:var(--red)">' + fmtRpSpace(recap.belum) + '</span></div>' +
      '<div class="kv"><span class="k">Sudah Disetor ke Penyedia</span><span class="v">' + fmtRpSpace(recap.disetor) + '</span></div>' +
      '<div class="kv"><span class="k">Saldo Kas (Pembulatan)</span><span class="v" style="color:var(--gold)">' + fmtRpSpace(recap.saldoKas) + "</span></div></div>";

    const recent = (S.data.violations || []).slice().sort((a, b) => String(b.violation_date).localeCompare(String(a.violation_date))).slice(0, 3);
    if (recent.length) {
      h += '<div class="section-head"><div><h2>Pelanggaran Terbaru ⚠️</h2><div class="sub">' + bulanIni + ' catatan bulan ini</div></div></div><div class="card">' +
        recent.map(v => '<div class="row-item"><div class="icon-tile red">⚠️</div><div class="row-main"><div class="row-title">' + esc(v.member_name || profileName(v.member_id)) + '</div>' +
          '<div class="row-sub">' + esc(v.type_name) + " • " + fmtDate(v.violation_date) + '</div></div><span class="badge b-red no-dot">+' + fmtNum(v.points) + " poin</span></div>").join("") + "</div>";
    }
    return h;
  }

  /* -------- Beranda Anggota -------- */
  const myItems = (S.data.bill_items || []).filter(i => i.member_id === u.id);
  const unpaid = myItems.filter(i => i.status === "belum_bayar" || i.status === "ditolak")
    .sort((a, b2) => String((billById(a.bill_id) || {}).due_date || "").localeCompare(String((billById(b2.bill_id) || {}).due_date || "")));
  const waiting = myItems.filter(i => i.status === "menunggu");
  const totalUnpaid = unpaid.reduce((s, i) => s + (Number(i.amount) || 0), 0);
  const myDue = (S.data.duties || []).filter(d => d.member_id === u.id).sort((a, b2) => a.day_of_week - b2.day_of_week);
  const recapAtt = attendanceRecapFor(u.id);
  const pts = myPoints();

  h += '<div class="stat-grid">' +
    statCard("Total Poin Saya", '<span style="color:' + (pts >= 50 ? "var(--red)" : pts > 0 ? "var(--amber)" : "var(--green)") + '">' + fmtNum(pts) + "</span>", pts >= 50 ? "⚠️ sudah tinggi, mohon diperhatikan pengurus" : "poin pelanggaran tercatat", pts >= 50 ? "danger" : "") +
    statCard("Tagihan Belum Lunas", fmtRp(totalUnpaid).replace("Rp", "Rp "), unpaid.length ? unpaid.length + " tagihan" : "semua lunas 🎉", unpaid.length ? "danger" : "") +
    statCard("Kehadiran Saya", recapAtt.persen + "%", recapAtt.hadir + " hadir dari " + recapAtt.total + " kegiatan", "") +
    statCard("Piket Saya / Minggu", fmtNum(myDue.length), myDue.length ? HARI[myDue[0].day_of_week - 1] + ": " + myDue[0].task : "tidak ada jadwal", "") +
  "</div>";

  h += '<div class="section-head"><div><h2>Tagihan yang Harus Dibayar 💳</h2><div class="sub">Klik untuk unggah bukti transfer</div></div></div>';
  if (!unpaid.length && !waiting.length) {
    h += emptyState("🎉", "Tidak ada tagihan tertunggak", "Semua iuran Anda sudah lunas atau dibebaskan. Terima kasih atas ketertibannya.");
  } else {
    h += unpaid.map(i => {
      const b = billById(i.bill_id);
      const over = itemIsOverdue(i);
      return '<div class="card bill-card ' + (over ? "overdue" : "") + '"><div class="flex" style="align-items:flex-start;gap:10px">' +
        '<div class="flex-1"><div style="font-weight:800;font-size:16px">' + esc(billTypeName(b ? b.bill_type_id : "")) +
        ' <span class="muted" style="font-weight:600;font-size:12.5px">' + esc(b ? periodLabel(b.period) : "") + "</span></div>" +
        '<div class="small muted">Jatuh tempo ' + esc(b ? fmtDate(b.due_date) : "-") + (over ? ' • <b style="color:var(--red)">SUDAH LEWAT ' + Math.abs(daysUntil(b.due_date) || 0) + " hari</b>" : daysUntil(b ? b.due_date : "") !== null && daysUntil(b.due_date) <= 7 ? " • <b style='color:var(--amber)'>" + daysUntil(b.due_date) + " hari lagi</b>" : "") + "</div></div>" +
        billStatusBadge(i.status) + "</div>" +
        '<div class="flex" style="align-items:center;justify-content:space-between;margin-top:10px;flex-wrap:wrap;gap:8px">' +
          '<span class="amount-big">' + fmtRpSpace(i.amount) + "</span>" +
          '<button class="btn btn-gold btn-sm" data-action="nav" data-page="pembayaran">Bayar / Unggah Bukti →</button></div>' +
        (i.status === "ditolak" && i.rejection_reason ? '<div class="alert red mt-12"><span class="ic">⛔</span><div><b>Alasan penolakan:</b> ' + esc(i.rejection_reason) + "</div></div>" : "") +
        "</div>";
    }).join("");
    if (waiting.length) {
      h += '<div class="card mt-12"><div class="flex" style="gap:10px;align-items:center"><span style="font-size:21px">⏳</span><div class="small"><b>' + waiting.length + ' pembayaran menunggu verifikasi admin.</b><br><span class="muted">Mohon bersabar, bukti Anda akan diperiksa pengurus.</span></div></div></div>';
    }
  }

  h += '<div class="section-head"><div><h2>Piket Saya Minggu Ini 🧹</h2></div><button class="btn btn-ghost btn-sm" data-action="nav" data-page="piket">Semua Jadwal</button></div>' +
    '<div class="card">' +
    (myDue.length ? myDue.map(d =>
      '<div class="row-item' + (Number(d.day_of_week) === dow ? " mine-row" : "") + '"><div class="icon-tile ' + (Number(d.day_of_week) === dow ? "gold" : "") + '">🧹</div>' +
      '<div class="row-main"><div class="row-title">' + esc(HARI[d.day_of_week - 1]) + (Number(d.day_of_week) === dow ? ' <span class="badge b-gold">Hari ini</span>' : "") + '</div>' +
      '<div class="row-sub">' + esc(d.task) + "</div></div></div>").join("")
      : '<p class="muted small">Anda belum terjadwal piket minggu ini.</p>') +
    "</div>";

  h += '<div class="section-head"><div><h2>Kehadiran Saya ✅</h2></div><button class="btn btn-ghost btn-sm" data-action="nav" data-page="absen">Absen</button></div>' +
    '<div class="card"><div class="flex" style="align-items:baseline;gap:8px"><span class="serif" style="font-size:34px;font-weight:700;color:var(--pine)">' + recapAtt.persen + '%</span><span class="muted small">persentase kehadiran</span></div>' +
    '<div class="progress"><div style="width:' + recapAtt.persen + '%"></div></div>' +
    '<div class="flex gap-12 wrap mt-12">' +
      '<span class="badge b-green">Hadir ' + recapAtt.hadir + "</span>" +
      '<span class="badge b-blue">Izin ' + recapAtt.izin + "</span>" +
      '<span class="badge b-purple">Sakit ' + recapAtt.sakit + "</span>" +
      '<span class="badge b-red">Alpa ' + recapAtt.alpa + "</span>" +
      (recapAtt.belum ? '<span class="badge b-gray">Belum dicatat ' + recapAtt.belum + "</span>" : "") +
    "</div></div>";

  const myRecent = (S.data.violations || []).filter(v => v.member_id === u.id).slice(0, 3);
  if (myRecent.length) {
    h += '<div class="section-head"><div><h2>Pelanggaran Terakhir Saya ⚠️</h2></div><button class="btn btn-ghost btn-sm" data-action="nav" data-page="pelanggaran">Riwayat</button></div>' +
      '<div class="card">' + myRecent.map(v =>
        '<div class="row-item"><div class="icon-tile red">⚠️</div><div class="row-main"><div class="row-title">' + esc(v.type_name) + '</div><div class="row-sub">' + fmtDate(v.violation_date) + (v.notes ? " • " + esc(v.notes) : "") + '</div></div><span class="badge b-red no-dot">+' + fmtNum(v.points) + "</span></div>").join("") + "</div>";
  }
  return h;
}

/* ============================================================
   ANGGOTA (admin/ketua)
   ============================================================ */
function renderAnggota() {
  const q = (S.ui.memberQuery || "").toLowerCase();
  const f = S.ui.memberFilter;
  const pmap = pointsMap();
  let list = (S.data.profiles || []).slice();
  if (f === "pending") list = list.filter(p => p.status === "pending");
  else if (f === "aktif") list = list.filter(p => p.status === "aktif");
  else if (f === "nonaktif") list = list.filter(p => p.status === "nonaktif");
  else if (f === "admin") list = list.filter(p => p.role === "admin" || p.role === "ketua");
  if (q) list = list.filter(p => (p.full_name + " " + p.username + " " + (p.phone || "")).toLowerCase().includes(q));
  list.sort((a, b) => {
    const rank = s => s === "pending" ? 0 : s === "aktif" ? 1 : 2;
    return rank(a.status) - rank(b.status) || a.full_name.localeCompare(b.full_name);
  });

  let h = pageHead("Data Anggota", "Kelola anggota asrama, akun, dan kata sandi") +
    '<div class="search-box mt-16"><span class="si">🔍</span><input class="input" data-search="member" placeholder="Cari nama, username, atau no. HP…" value="' + esc(S.ui.memberQuery) + '"></div>' +
    '<div class="chip-row">' +
      [["semua", "Semua"], ["aktif", "Aktif"], ["pending", "⏳ Pending (" + pendingCount() + ")"], ["nonaktif", "Nonaktif"], ["admin", "Pengurus"]]
        .map(c => '<button class="chip ' + (f === c[0] ? "active" : "") + '" data-action="member-filter" data-filter="' + c[0] + '">' + c[1] + "</button>").join("") +
    "</div>";

  const pendings = (S.data.profiles || []).filter(p => p.status === "pending");
  if (pendings.length) {
    h += '<div class="card" style="border:1.5px solid #EAD9A8;background:#FFFBEC"><div class="eyebrow">Menunggu Konfirmasi</div>' +
      pendings.map(p =>
        '<div class="row-item">' + avatarHtml(p, "sm") +
        '<div class="row-main"><div class="row-title">' + esc(p.full_name) + "</div>" +
        '<div class="row-sub">@' + esc(p.username) + " • " + esc(p.phone || "HP belum diisi") + " • daftar " + fmtDate(p.created_at) + "</div></div>" +
        '<button class="btn btn-primary btn-xs" data-action="member-approve" data-id="' + p.id + '">Setujui</button>' +
        '<button class="btn btn-danger btn-xs" data-action="member-reject" data-id="' + p.id + '">Tolak</button></div>'
      ).join("") + "</div><div class=\"mt-8\"></div>";
  }

  if (!list.length) h += emptyState("👥", "Tidak ada anggota", "Coba kata kunci atau filter lain.");
  else {
    h += '<div class="card">' + list.map(p => {
      const isMe = S.user && p.id === S.user.id;
      const pts = pmap[p.id] || 0;
      return '<div class="row-item" style="flex-wrap:wrap">' + avatarHtml(p) +
        '<div class="row-main"><div class="row-title">' + esc(p.full_name) + (isMe ? ' <span class="badge b-gold no-dot">Saya</span>' : "") + "</div>" +
        '<div class="row-sub">@' + esc(p.username) + " • " + esc(p.phone || "-") + "</div>" +
        '<div class="mt-8 flex gap-8 wrap">' + statusProfileBadge(p.status) +
          '<span class="badge ' + (p.role === "ketua" ? "b-pine" : p.role === "admin" ? "b-purple" : "b-blue") + ' no-dot">' + esc(roleLabel(p.role)) + "</span>" +
          (isMemberProfile(p) ? '<span class="badge b-gold no-dot">🏠 Anggota asrama</span><span class="badge b-gray no-dot">⚠️ ' + pts + " poin</span>" : '<span class="badge b-gray no-dot">Bukan anggota asrama</span>') +
        "</div></div>" +
        '<div class="flex gap-8 wrap">' +
          (p.phone ? '<a class="icon-btn-link" href="' + waLink(p.phone) + '" target="_blank" rel="noopener" title="Chat WhatsApp">💬</a>' : "") +
          '<button class="btn btn-ghost btn-xs" data-action="member-edit" data-id="' + p.id + '">✎ Ubah</button>' +
          '<button class="btn btn-ghost btn-xs" data-action="member-reset" data-id="' + p.id + '">🔑 Sandi</button>' +
          (p.status === "aktif"
            ? '<button class="btn btn-danger btn-xs" data-action="member-deactivate" data-id="' + p.id + '">Nonaktifkan</button>'
            : p.status === "nonaktif"
              ? '<button class="btn btn-soft btn-xs" data-action="member-activate" data-id="' + p.id + '">Aktifkan</button> <button class="btn btn-danger btn-xs" data-action="member-delete" data-id="' + p.id + '">Hapus</button>'
              : "") +
        "</div></div>";
    }).join("") + "</div>";
  }
  h += '<p class="small muted mt-12">Anggota nonaktif dapat diaktifkan kembali atau dihapus permanen. Hanya <b>Ketua Asrama</b> yang dapat menambah / mengubah admin.</p>';
  h += '<button class="fab" data-action="member-add" aria-label="Tambah anggota">＋</button>';
  return h;
}
function openMemberForm(profile) {
  const isEdit = !!profile;
  const p = profile || { full_name: "", username: "", phone: "", role: "anggota", status: "aktif" };
  const canRole = isKetua();
  openModal(
    sheetHead(isEdit ? "Ubah Anggota" : "Tambah Anggota", isEdit ? "@" + p.username : "Akun langsung aktif — anggota bisa login setelah dibuat") +
    '<form data-form="member-save">' +
      '<input type="hidden" name="id" value="' + (isEdit ? p.id : "") + '">' +
      '<div class="field"><label>Nama Lengkap</label><input class="input" name="full_name" required value="' + esc(p.full_name) + '" placeholder="Nama lengkap"></div>' +
      (isEdit ? "" : '<div class="field"><label>Username</label><input class="input" name="username" required value="' + esc(p.username) + '" placeholder="cth. budi" autocapitalize="none"><p class="hint">Email internal: username@asrama.local</p></div>') +
      '<div class="field"><label>No. HP / WhatsApp</label><input class="input" name="phone" inputmode="tel" value="' + esc(p.phone || "") + '" placeholder="08xxxxxxxxxx"></div>' +
      (isEdit ? "" : '<div class="field"><label>Kata Sandi Sementara</label><input class="input" type="text" name="password" required minlength="6" placeholder="Minimal 6 karakter"><p class="hint">Sampaikan kepada anggota; ia dapat menggantinya di menu Ganti Kata Sandi.</p></div>') +
      '<label class="check-row"><input type="checkbox" name="is_member" ' + ((!isEdit || isMemberProfile(p)) ? "checked" : "") + '> Anggota asrama (ikut tagihan, piket, absen, dan poin)</label>' +
      '<p class="hint" style="margin:-6px 0 12px">Status ini terpisah dari hak akses: Ketua/Admin yang tinggal di asrama tetap dicentang agar terdata di pembayaran dll. Kosongkan hanya untuk pengurus yang tidak tinggal di asrama.</p>' +
      (canRole
        ? '<div class="field"><label>Hak Akses</label><select class="input" name="role">' +
            '<option value="anggota"' + (p.role === "anggota" ? " selected" : "") + ">Anggota</option>" +
            '<option value="admin"' + (p.role === "admin" ? " selected" : "") + ">Admin</option>" +
            (isEdit && p.role === "ketua" ? '<option value="ketua" selected>Ketua Asrama</option>' : "") +
          "</select><p class=\"hint\">Hanya Ketua Asrama yang dapat menetapkan admin. Ketua tidak dapat diubah oleh admin biasa.</p></div>"
        : '<div class="alert amber mb-12"><span class="ic">👑</span><div>Hanya Ketua Asrama yang dapat menambah/mengubah admin. Akun baru akan dibuat sebagai <b>anggota</b>.</div></div>') +
      (isEdit
        ? '<div class="field"><label>Status Akun</label><select class="input" name="status">' +
            '<option value="aktif"' + (p.status === "aktif" ? " selected" : "") + ">Aktif</option>" +
            '<option value="pending"' + (p.status === "pending" ? " selected" : "") + ">Menunggu konfirmasi</option>" +
            '<option value="nonaktif"' + (p.status === "nonaktif" ? " selected" : "") + ">Nonaktif</option></select></div>"
        : "") +
      '<button class="btn btn-primary btn-block" type="submit">' + (isEdit ? "Simpan Perubahan" : "Tambah Anggota") + "</button>" +
    "</form>"
  );
}
function openResetPasswordForm(profile) {
  openModal(
    sheetHead("Reset Kata Sandi", profile.full_name + " (@" + profile.username + ")") +
    '<form data-form="member-reset"><input type="hidden" name="id" value="' + profile.id + '">' +
      '<div class="alert amber mb-12"><span class="ic">🔑</span><div>Kata sandi lama tidak dapat dilihat. Masukkan kata sandi sementara baru, lalu sampaikan ke anggota ybs.</div></div>' +
      '<div class="field"><label>Kata Sandi Baru</label><input class="input" type="text" name="password" required minlength="6" placeholder="Minimal 6 karakter"></div>' +
      '<button class="btn btn-primary btn-block" type="submit">Reset Kata Sandi</button></form>'
  );
}

/* ============================================================
   ATURAN
   ============================================================ */
function renderAturan() {
  const q = (S.ui.ruleQuery || "").toLowerCase();
  let list = (S.data.rules || []).slice().sort((a, b) => (a.sort_order || 0) - (b.sort_order || 0));
  if (q) list = list.filter(r => (r.title + " " + r.content + " " + (r.category || "")).toLowerCase().includes(q));
  let h = pageHead("Aturan Asrama", "Tata tertib yang wajib dipatuhi seluruh anggota") +
    '<div class="search-box mt-16"><span class="si">🔍</span><input class="input" data-search="rule" placeholder="Cari aturan…" value="' + esc(S.ui.ruleQuery) + '"></div>';
  if (!list.length) h += emptyState("📜", q ? "Aturan tidak ditemukan" : "Belum ada aturan", isAdminView() ? "Tambahkan aturan pertama dengan tombol + di bawah." : "Aturan akan diumumkan oleh pengurus.");
  else {
    h += '<div class="card">' + list.map((r, idx) =>
      '<div class="rule-item" style="padding-top:' + (idx === 0 ? "4px" : "16px") + '">' +
        '<div class="rule-num">' + pad2((r.sort_order || idx + 1)) + "</div>" +
        '<div class="rule-body"><div class="flex" style="align-items:center;gap:8px;flex-wrap:wrap"><h3>' + esc(r.title) + "</h3>" +
          (r.category ? '<span class="badge b-gold no-dot">' + esc(r.category) + "</span>" : "") + "</div>" +
          "<p>" + esc(r.content) + "</p>" +
          (isAdminView() ? '<div class="flex gap-8 mt-8"><button class="btn btn-ghost btn-xs" data-action="rule-edit" data-id="' + r.id + '">✎ Ubah</button>' +
            '<button class="btn btn-danger btn-xs" data-action="rule-delete" data-id="' + r.id + '">Hapus</button></div>' : "") +
        "</div></div>"
    ).join("") + "</div>";
  }
  if (isAdminView()) h += '<button class="fab" data-action="rule-add" aria-label="Tambah aturan">＋</button>';
  return h;
}
function openRuleForm(rule) {
  const r = rule || { title: "", category: "", content: "", sort_order: (S.data.rules.length + 1) };
  openModal(
    sheetHead(rule ? "Ubah Aturan" : "Tambah Aturan") +
    '<form data-form="rule-save"><input type="hidden" name="id" value="' + (rule ? rule.id : "") + '">' +
      '<div class="field"><label>Judul Aturan</label><input class="input" name="title" required value="' + esc(r.title) + '" placeholder="cth. Jam Malam"></div>' +
      '<div class="form-grid"><div class="field"><label>Kategori</label><input class="input" name="category" value="' + esc(r.category || "") + '" placeholder="cth. Ketertiban"></div>' +
      '<div class="field"><label>Urutan</label><input class="input" type="number" name="sort_order" value="' + esc(r.sort_order || 1) + '"></div></div>' +
      '<div class="field"><label>Isi Aturan</label><textarea class="input" name="content" required placeholder="Tuliskan aturan secara jelas…">' + esc(r.content) + "</textarea></div>" +
      '<button class="btn btn-primary btn-block" type="submit">Simpan Aturan</button></form>'
  );
}

/* ============================================================
   PELANGGARAN
   ============================================================ */
function renderPelanggaran() {
  const admin = isAdminView();
  let tab = S.ui.violationTab;
  if (!admin) tab = "catatan";
  if (tab !== "catatan" && tab !== "jenis" && tab !== "peringkat") tab = "catatan";

  let h = pageHead("Poin Pelanggaran", admin ? "Catat pelanggaran, kelola jenis & poin, lihat peringkat" : "Total dan riwayat poin pelanggaran Anda") +
    warningBoardHtml() +
    '<div class="seg mt-16">' +
      '<button data-action="violation-tab" data-tab="catatan" class="' + (tab === "catatan" ? "active" : "") + '">📋 Catatan</button>' +
      (admin ? '<button data-action="violation-tab" data-tab="jenis" class="' + (tab === "jenis" ? "active" : "") + '">⚙️ Jenis &amp; Poin</button>' +
               '<button data-action="violation-tab" data-tab="peringkat" class="' + (tab === "peringkat" ? "active" : "") + '">🏆 Peringkat</button>' : "") +
    "</div>";

  if (tab === "catatan") {
    if (admin) {
      const list = (S.data.violations || []).slice().sort((a, b) => String(b.violation_date).localeCompare(String(a.violation_date)));
      h += '<div class="mt-12"><button class="btn btn-primary btn-block" data-action="violation-add">＋ Catat Pelanggaran Baru</button></div>';
      if (!list.length) h += emptyState("✅", "Belum ada pelanggaran", "Tidak ada catatan pelanggaran sejauh ini. Asrama tertib!");
      else h += '<div class="card mt-12">' + list.map(v =>
        '<div class="row-item"><div class="icon-tile red">⚠️</div><div class="row-main"><div class="row-title">' + esc(v.member_name || profileName(v.member_id)) + '</div>' +
        '<div class="row-sub">' + esc(v.type_name) + " • " + fmtDate(v.violation_date) + (v.notes ? "<br>" + esc(v.notes) : "") + "</div></div>" +
        '<div class="center"><span class="badge b-red no-dot" style="font-size:13px;padding:7px 12px">+' + fmtNum(v.points) + "</span>" +
        '<div class="mt-8"><button class="btn btn-ghost btn-xs" data-action="violation-delete" data-id="' + v.id + '">Hapus</button></div></div></div>'
      ).join("") + "</div>";
    } else {
      const pts = myPoints();
      const mine = (S.data.violations || []).filter(v => v.member_id === S.user.id)
        .slice().sort((a, b) => String(b.violation_date).localeCompare(String(a.violation_date)));
      h += '<div class="hero-card mt-16" style="text-align:center;padding:26px 20px"><div class="eyebrow" style="color:#D8C58C">Total Poin Saya</div>' +
        '<div class="serif" style="font-size:52px;font-weight:700;color:#fff;line-height:1.1">' + fmtNum(pts) + "</div>" +
        '<div style="color:#BCD2C4" class="small">' + (pts >= 50 ? "⚠️ Poin sudah tinggi — pengurus akan melakukan pembinaan." : pts > 0 ? "Jaga ketertiban agar poin tidak bertambah." : "🎉 Belum ada pelanggaran. Pertahankan!") + "</div></div>";
      if (!mine.length) h += emptyState("✅", "Bersih dari pelanggaran", "Anda belum memiliki catatan pelanggaran.");
      else h += '<div class="card mt-12">' + mine.map(v =>
        '<div class="row-item"><div class="icon-tile red">⚠️</div><div class="row-main"><div class="row-title">' + esc(v.type_name) + '</div>' +
        '<div class="row-sub">' + fmtDate(v.violation_date) + (v.notes ? " • " + esc(v.notes) : "") + '</div></div><span class="badge b-red no-dot">+' + fmtNum(v.points) + "</span></div>"
      ).join("") + "</div>";
    }
  }

  if (tab === "jenis" && admin) {
    const types = (S.data.violation_types || []).slice().sort((a, b) => (a.points || 0) - (b.points || 0));
    h += '<div class="alert blue mt-12"><span class="ic">💡</span><div>Poin yang tercatat <b>disalin ke setiap catatan</b> saat disimpan, sehingga riwayat lama tidak berubah walaupun jenis diubah di sini.</div></div>';
    if (!types.length) h += emptyState("⚙️", "Belum ada jenis pelanggaran", "Tambahkan jenis pelanggaran pertama.");
    else h += '<div class="card mt-12">' + types.map(t =>
      '<div class="row-item"><div class="icon-tile amber">⚠️</div><div class="row-main"><div class="row-title">' + esc(t.name) + '</div>' +
      '<div class="row-sub">' + esc(t.description || "-") + "</div></div>" +
      '<span class="badge b-red no-dot" style="font-size:13px;padding:7px 12px">' + fmtNum(t.points) + ' poin</span>' +
      '<button class="btn btn-ghost btn-xs" data-action="vtype-edit" data-id="' + t.id + '">✎</button>' +
      '<button class="btn btn-danger btn-xs" data-action="vtype-delete" data-id="' + t.id + '">Hapus</button></div>'
    ).join("") + "</div>";
    h += '<button class="fab" data-action="vtype-add" aria-label="Tambah jenis pelanggaran">＋</button>';
  }

  if (tab === "peringkat" && admin) {
    const pmap = pointsMap();
    const ranked = activeMembers()
      .map(p => ({ p: p, pts: pmap[p.id] || 0 }))
      .sort((a, b) => b.pts - a.pts || a.p.full_name.localeCompare(b.p.full_name));
    const max = Math.max(1, ...ranked.map(r => r.pts));
    h += '<div class="card mt-12">' + ranked.map((r, i) =>
      '<div class="rank-row"><div class="rank-num ' + (i === 0 ? "r1" : i === 1 ? "r2" : i === 2 ? "r3" : "") + '">' + (i + 1) + "</div>" +
      avatarHtml(r.p, "sm") +
      '<div class="flex-1" style="min-width:0"><div class="row-title">' + esc(r.p.full_name) + (i === 0 && r.pts > 0 ? ' 👑' : "") + "</div>" +
      '<div class="rank-bar"><div style="width:' + Math.round((r.pts / max) * 100) + '%"></div></div></div>' +
      '<span class="badge ' + (r.pts >= 50 ? "b-red" : r.pts > 0 ? "b-amber" : "b-green") + ' no-dot" style="font-size:12.5px;padding:6px 11px">' + r.pts + " poin</span></div>"
    ).join("") + "</div>" +
    '<p class="small muted mt-12">Peringkat diurutkan dari poin tertinggi. Data ini hanya dapat dilihat pengurus; anggota hanya melihat poin miliknya.</p>';
  }
  return h;
}
function openViolationForm() {
  const types = (S.data.violation_types || []).filter(t => t.is_active !== false);
  openModal(
    sheetHead("Catat Pelanggaran", "Poin disalin ke catatan dan tidak berubah oleh perubahan jenis di kemudian hari") +
    '<form data-form="violation-save">' +
      '<div class="field"><label>Anggota</label><select class="input" name="member_id" required>' + memberOptions("", "-- Pilih anggota --") + "</select></div>" +
      '<div class="field"><label>Jenis Pelanggaran</label><select class="input" name="violation_type_id" required data-change="violation-type">' +
        '<option value="">-- Pilih jenis --</option>' +
        types.map(t => '<option value="' + t.id + '">' + esc(t.name) + " (" + fmtNum(t.points) + " poin)</option>").join("") +
      "</select><div id=\"violation-points-preview\" class=\"hint\"></div></div>" +
      '<div class="field"><label>Tanggal</label><input class="input" type="date" name="violation_date" required value="' + todayISO() + '"></div>' +
      '<div class="field"><label>Catatan</label><textarea class="input" name="notes" placeholder="Kronologi singkat kejadian…"></textarea></div>' +
      '<button class="btn btn-primary btn-block" type="submit">Simpan Catatan Pelanggaran</button></form>'
  );
}
function openVTypeForm(t) {
  const vt = t || { name: "", points: 10, description: "" };
  openModal(
    sheetHead(t ? "Ubah Jenis Pelanggaran" : "Tambah Jenis Pelanggaran") +
    '<form data-form="vtype-save"><input type="hidden" name="id" value="' + (t ? t.id : "") + '">' +
      '<div class="field"><label>Nama Pelanggaran</label><input class="input" name="name" required value="' + esc(vt.name) + '" placeholder="cth. Tidak piket"></div>' +
      '<div class="field"><label>Poin</label><input class="input" type="number" min="1" max="1000" name="points" required value="' + esc(vt.points) + '"></div>' +
      '<div class="field"><label>Keterangan</label><input class="input" name="description" value="' + esc(vt.description || "") + '" placeholder="Opsional"></div>' +
      '<button class="btn btn-primary btn-block" type="submit">Simpan Jenis</button></form>'
  );
}

/* ============================================================
   LOGIN / SESI / BOOT
   ============================================================ */
function setBusy(btn, busy) {
  if (!btn) return;
  if (busy) {
    if (!btn.dataset.origHtml) btn.dataset.origHtml = btn.innerHTML;
    btn.disabled = true;
    btn.innerHTML = '<span class="spin-sm"></span>Memproses…';
  } else {
    btn.disabled = false;
    if (btn.dataset.origHtml) btn.innerHTML = btn.dataset.origHtml;
  }
}
async function doLogin(username, password) {
  const prof = await loginUser(username, password);
  if (prof.status === "pending") {
    renderBlocked("Menunggu Konfirmasi", "Pendaftaran akun @" + prof.username + " telah kami terima dan sedang menunggu persetujuan ketua/admin asrama. Silakan kembali lagi setelah dikonfirmasi. Terima kasih atas kesabarannya.");
    return;
  }
  if (prof.status === "nonaktif") {
    renderBlocked("Akun Nonaktif", "Akun @" + prof.username + " telah dinonaktifkan oleh pengurus. Silakan hubungi ketua asrama apabila ini kekeliruan.");
    return;
  }
  await loadAll();
  if (S.mode === "demo") {
    try { localStorage.setItem("asramaku-demo-user", prof.username); } catch (e) {}
  }
  S.page = pageFromHash() || "beranda";
  renderApp();
  toast("Selamat datang, " + prof.full_name.split(" ")[0] + "!");
}
function pageFromHash() {
  const m = String(location.hash || "").match(/^#\/([a-z\-]+)/);
  return m ? m[1] : null;
}
async function doLogout() {
  try { localStorage.removeItem("asramaku-demo-user"); } catch (e) {}
  await logoutUser();
  closeModal();
  authTab = "masuk";
  renderAuth();
  window.scrollTo({ top: 0 });
}
function deleteProfileLocal(id) {
  const target = profileById(id);
  if (target) delete S.credentials[target.username];
  S.data.profiles = S.data.profiles.filter(p => p.id !== id);
  S.data.duties = S.data.duties.map(d => d.member_id === id ? Object.assign({}, d, { member_id: null }) : d);
  S.data.violations = S.data.violations.map(v => v.member_id === id ? Object.assign({}, v, { member_id: null }) : v);
  S.data.attendance = S.data.attendance.filter(a => a.member_id !== id);
  S.data.bill_items = S.data.bill_items.filter(i => i.member_id !== id);
  persistDemo();
}
async function deleteProfileEverywhere(id) {
  if (S.mode === "demo") { deleteProfileLocal(id); return; }
  await adminDeleteAuthUser(id);
}
async function deleteBillCascade(billId) {
  if (S.mode === "demo") {
    S.data.bill_items = S.data.bill_items.filter(i => i.bill_id !== billId);
    S.data.provider_payments = S.data.provider_payments.filter(p => p.bill_id !== billId);
    S.data.bills = S.data.bills.filter(b => b.id !== billId);
    persistDemo();
    return;
  }
  for (const i of itemsForBill(billId)) await dbDelete("bill_items", i.id);
  for (const p of (S.data.provider_payments || []).filter(x => x.bill_id === billId)) await dbDelete("provider_payments", p.id);
  await dbDelete("bills", billId);
}

/* ============================================================
   EVENT GLOBAL — klik
   ============================================================ */
document.addEventListener("click", async (e) => {
  const el = e.target.closest("[data-action]");
  if (!el) return;
  const action = el.dataset.action;
  const id = el.dataset.id;

  try {
    switch (action) {
      case "close-modal": closeModal(); break;
      case "confirm-ok": {
        const cb = __confirmCb; __confirmCb = null; closeModal();
        if (cb) await cb();
        break;
      }
      case "auth-tab": authTab = el.dataset.tab; renderAuth(); break;
      case "demo-login": {
        setBusy(el, true);
        const u = el.dataset.user;
        const pw = u === "ketua" ? "ketua123" : u === "admin" ? "admin123" : "anggota123";
        await doLogin(u, pw);
        break;
      }
      case "logout": await doLogout(); break;
      case "reset-demo":
        confirmAction("Atur Ulang Data Demo?", "Seluruh data demo akan dikembalikan ke kondisi awal (akun ketua/admin/anggota, contoh piket, absen, dan tagihan). Lanjutkan?", "Ya, Atur Ulang", async () => {
          resetDemo();
          try { localStorage.removeItem("asramaku-demo-user"); } catch (err) {}
          S.user = null;
          renderAuth();
          toast("Data demo telah diatur ulang.");
        });
        break;
      case "mode-switch": {
        const mode = el.dataset.mode === "anggota" ? "anggota" : "pengelola";
        if (mode !== S.ui.viewMode) {
          setViewMode(mode);
          if (S.ui.violationTab !== "catatan" && mode === "anggota") S.ui.violationTab = "catatan";
          S.page = "beranda";
          renderApp();
          window.scrollTo({ top: 0 });
        }
        break;
      }
      case "open-menu": openMenu(); break;
      case "nav": navigate(el.dataset.page); break;
      case "nav-close": closeModal(); navigate(el.dataset.page); break;

      /* Anggota */
      case "member-filter": S.ui.memberFilter = el.dataset.filter; renderPage(); break;
      case "member-add": openMemberForm(null); break;
      case "member-edit": { const p = profileById(id); if (p) openMemberForm(p); break; }
      case "member-reset": { const p = profileById(id); if (p) openResetPasswordForm(p); break; }
      case "member-approve": {
        const p = profileById(id);
        confirmAction("Setujui Pendaftaran?", "Akun @" + (p ? p.username : "") + " (" + (p ? p.full_name : "") + ") akan diaktifkan dan dapat langsung masuk.", "Ya, Setujui", async () => {
          await dbUpdate("profiles", id, { status: "aktif" }); toast("Pendaftaran disetujui. Akun kini aktif."); renderPage();
        });
        break;
      }
      case "member-reject": {
        const p = profileById(id);
        confirmAction("Tolak Pendaftaran?", "Akun @" + (p ? p.username : "") + " akan dinonaktifkan (tidak dapat masuk). Data pendaftaran tetap tersimpan dan dapat dihapus permanen dari daftar nonaktif.", "Ya, Tolak", async () => {
          await dbUpdate("profiles", id, { status: "nonaktif" }); toast("Pendaftaran ditolak / akun dinonaktifkan."); renderPage();
        });
        break;
      }
      case "member-deactivate": {
        const p = profileById(id);
        if (!p) break;
        if (p.role === "ketua") { toast("Akun Ketua Asrama tidak dapat dinonaktifkan.", true); break; }
        if (p.id === S.user.id) { toast("Anda tidak dapat menonaktifkan akun sendiri.", true); break; }
        confirmAction("Nonaktifkan Anggota?", p.full_name + " tidak akan dapat masuk. Riwayatnya tetap tersimpan dan dapat diaktifkan kembali.", "Ya, Nonaktifkan", async () => {
          await dbUpdate("profiles", id, { status: "nonaktif" }); toast("Anggota dinonaktifkan."); renderPage();
        });
        break;
      }
      case "member-activate":
        await dbUpdate("profiles", id, { status: "aktif" }); toast("Anggota diaktifkan kembali."); renderPage(); break;
      case "member-delete": {
        const p = profileById(id);
        if (!p) break;
        if (p.role === "ketua") { toast("Akun Ketua tidak dapat dihapus.", true); break; }
        confirmAction("Hapus Permanen Anggota?", "Akun " + p.full_name + " beserta aksesnya akan dihapus permanen. Riwayat pelanggaran tetap tersimpan tanpa nama akun. Tindakan ini tidak dapat dibatalkan.", "Ya, Hapus Permanen", async () => {
          await deleteProfileEverywhere(id); toast("Anggota telah dihapus."); renderPage();
        });
        break;
      }

      /* Aturan */
      case "rule-add": openRuleForm(null); break;
      case "rule-edit": { const r = (S.data.rules || []).find(x => x.id === id); if (r) openRuleForm(r); break; }
      case "rule-delete":
        confirmAction("Hapus Aturan?", "Aturan ini akan dihapus dari daftar. Anggota tidak lagi dapat membacanya.", "Ya, Hapus", async () => {
          await dbDelete("rules", id); toast("Aturan dihapus."); renderPage();
        }); break;

      /* Pelanggaran */
      case "violation-tab": S.ui.violationTab = el.dataset.tab; renderPage(); break;
      case "violation-add": openViolationForm(); break;
      case "violation-delete":
        confirmAction("Hapus Catatan Pelanggaran?", "Catatan ini akan dihapus dan poin anggota berkurang. Pastikan ini koreksi yang benar.", "Ya, Hapus", async () => {
          await dbDelete("violations", id); toast("Catatan pelanggaran dihapus."); renderPage();
        }); break;
      case "vtype-add": openVTypeForm(null); break;
      case "vtype-edit": { const t = (S.data.violation_types || []).find(x => x.id === id); if (t) openVTypeForm(t); break; }
      case "vtype-delete":
        confirmAction("Hapus Jenis Pelanggaran?", "Jenis ini hanya dihapus dari daftar pilihan. Catatan pelanggaran lama tetap menyimpan nama & poin saat dicatat.", "Ya, Hapus", async () => {
          await dbDelete("violation_types", id); toast("Jenis pelanggaran dihapus."); renderPage();
        }); break;

      /* Piket */
      case "duty-add": openDutyForm(null, todayDow()); break;
      case "duty-add-day": openDutyForm(null, Number(el.dataset.day)); break;
      case "duty-edit": { const d = (S.data.duties || []).find(x => x.id === id); if (d) openDutyForm(d); break; }
      case "duty-delete":
        confirmAction("Hapus Jadwal Piket?", "Slot piket ini akan dihapus dari jadwal minggu berjalan.", "Ya, Hapus", async () => {
          await dbDelete("duties", id); toast("Jadwal piket dihapus."); renderPage();
        }); break;
      case "duty-random": askRandomizeDuties(); break;
      case "duty-mine-toggle": S.ui.dutyMineOnly = !S.ui.dutyMineOnly; renderPage(); break;

      /* Absen */
      case "activity-add": openActivityForm(null); break;
      case "activity-edit": { const a = activityById(id); if (a) openActivityForm(a); break; }
      case "activity-delete":
        confirmAction("Hapus Kegiatan?", "Kegiatan beserta seluruh catatan absennya akan dihapus.", "Ya, Hapus", async () => {
          for (const att of (S.data.attendance || []).filter(x => x.activity_id === id)) await dbDelete("attendance", att.id);
          await dbDelete("activities", id);
          if (S.ui.activityDetailId === id) S.ui.activityDetailId = null;
          toast("Kegiatan dihapus."); renderPage();
        }); break;
      case "activity-detail":
        S.ui.activityDetailId = S.ui.activityDetailId === id ? null : id; renderPage(); break;
      case "activity-mark-all":
        confirmAction("Tandai Semua Hadir?", "Seluruh anggota aktif akan ditandai hadir pada kegiatan ini. Status izin/sakit/alpa yang sudah dicatat akan berubah menjadi hadir (kecuali absen mandiri berfoto).", "Ya, Semua Hadir", async () => { await markAllPresent(id); });
        break;
      case "att-set": {
        setBusy(el, true);
        await setAttendanceStatus(el.dataset.activity, el.dataset.member, el.dataset.status, {});
        renderPage();
        break;
      }
      case "att-cleanup": await cleanupExpiredAttendancePhotosServer(); renderPage(); break;
      case "att-start-camera": await startAttendanceCamera(); break;
      case "att-submit":
        setBusy(el, true);
        await window.submitAttendanceCapture();
        renderPage();
        break;
      case "self-attendance": {
        const a = activityById(id);
        if (a) openAttendanceCamera(a, async (result) => {
          await submitSelfAttendance(a, result);
          renderPage();
        });
        break;
      }
      case "self-leave": { const a = activityById(id); if (a) openSelfLeaveForm(a); break; }
      case "att-photo-view": {
        const att = (S.data.attendance || []).find(x => x.id === id);
        if (att && att.photo_url) {
          const act = activityById(att.activity_id);
          await openFileViewer(att.photo_url, "attendance-photos", "Foto Absen GPS", {
            subtitle: profileName(att.member_id) + (act ? " • " + act.name : ""),
            note: att.latitude ? "Koordinat: " + Number(att.latitude).toFixed(6) + ", " + Number(att.longitude).toFixed(6) + (att.accuracy ? " (±" + att.accuracy + " m)" : "") + ". Foto terhapus otomatis setelah 7 hari; riwayat absen tetap tercatat." : "Foto terhapus otomatis setelah 7 hari; riwayat absen tetap tercatat.",
            deleteAction: isAdminView() ? "att-photo-delete" : null,
            deleteData: { id: att.id },
            deleteLabel: "Hapus Foto (Hemat Penyimpanan)"
          });
        }
        break;
      }
      case "att-photo-delete": {
        const att = (S.data.attendance || []).find(x => x.id === id);
        if (!att) break;
        confirmAction("Hapus Foto Absen Ini?", "Berkas foto akan dihapus dari penyimpanan. Status & riwayat absen anggota tetap tercatat.", "Ya, Hapus Foto", async () => {
          await deleteStoredFile(att.photo_url, "attendance-photos");
          await dbUpdate("attendance", att.id, { photo_url: null });
          toast("Foto absen dihapus. Riwayat tetap tercatat."); renderPage();
        });
        break;
      }

      /* Pembayaran */
      case "payment-tab": S.ui.paymentTab = el.dataset.tab; renderPage(); break;
      case "bill-create-open": openCreateBillForm(); break;
      case "bill-open": {
        S.ui.billDetailId = id; S.ui.paymentTab = "tagihan";
        await renderPage();
        const t = document.getElementById("bill-detail");
        if (t) t.scrollIntoView({ behavior: "smooth", block: "start" });
        break;
      }
      case "bill-close-detail": S.ui.billDetailId = null; renderPage(); break;
      case "bill-pay-open": {
        const item = (S.data.bill_items || []).find(x => x.id === id);
        if (item) openPayForm(item);
        break;
      }
      /* QRIS */
      case "qris-manage": openQrisForm(el.dataset.type); break;
      case "qris-view-setting": {
        const s = qrisSettingFor(el.dataset.type);
        if (s) await openFileViewer(s.image_path, "qris-images", "QRIS " + billTypeName(el.dataset.type), { subtitle: s.merchant_name || "Merchant QRIS" });
        break;
      }
      case "qris-delete-setting": {
        const s = qrisSettingFor(el.dataset.type);
        if (!s) break;
        confirmAction("Hapus QRIS " + billTypeName(el.dataset.type) + "?", "Gambar QRIS jenis ini akan dihapus. Anggota sementara tidak bisa membayar jenis ini lewat QRIS sampai pengurus mengunggah yang baru.", "Ya, Hapus QRIS", async () => {
          await deleteStoredFile(s.image_path, "qris-images");
          await dbDelete("qris_settings", s.id);
          toast("QRIS dihapus."); renderPage();
        });
        break;
      }
      case "qris-pay": {
        const item = (S.data.bill_items || []).find(x => x.id === id);
        if (item) await openQrisPayModal(item);
        break;
      }
      case "qris-download": {
        const item = (S.data.bill_items || []).find(x => x.id === id);
        if (item) { setBusy(el, true); try { await downloadQrisPoster(item); } finally { setBusy(el, false); } }
        break;
      }
      case "bill-proof-view": {
        const item = (S.data.bill_items || []).find(x => x.id === id);
        if (item && item.proof_url) {
          const b = billById(item.bill_id);
          await openFileViewer(item.proof_url, "payment-proofs", "Bukti Pembayaran", {
            subtitle: profileName(item.member_id) + " • " + billTypeName(b ? b.bill_type_id : "") + " " + (b ? periodLabel(b.period) : "") + " • " + fmtRpSpace(item.amount),
            deleteAction: isAdminView() ? "bill-proof-delete" : null,
            deleteData: { id: item.id },
            deleteLabel: "Hapus Bukti (Hemat Penyimpanan)"
          });
        }
        break;
      }
      case "bill-proof-delete": {
        const item = (S.data.bill_items || []).find(x => x.id === id);
        if (!item) break;
        confirmAction("Hapus Bukti Pembayaran?", "Berkas bukti " + profileName(item.member_id) + " akan dihapus dari penyimpanan privat agar tidak memenuhi kuota. Status pembayaran tidak berubah kecuali masih menunggu verifikasi (kembali ke Belum Bayar).", "Ya, Hapus Bukti", async () => {
          await deleteStoredFile(item.proof_url, "payment-proofs");
          const patch = { proof_url: null, proof_name: null };
          if (item.status === "menunggu") { patch.status = "belum_bayar"; patch.paid_at = null; }
          await dbUpdate("bill_items", item.id, patch);
          toast("Bukti pembayaran telah dihapus."); renderPage();
        });
        break;
      }
      case "bill-item-approve": {
        const item = (S.data.bill_items || []).find(x => x.id === id);
        if (!item) break;
        await dbUpdate("bill_items", id, { status: "lunas", verified_at: nowISO(), verified_by: S.user.id, rejection_reason: "", paid_at: item.paid_at || nowISO() });
        toast("Pembayaran disetujui / lunas."); renderPage(); break;
      }
      case "bill-item-reject": {
        const item = (S.data.bill_items || []).find(x => x.id === id);
        if (item) openRejectForm(item);
        break;
      }
      case "bill-item-cash": {
        const item = (S.data.bill_items || []).find(x => x.id === id);
        if (!item) break;
        confirmAction("Tandai Lunas Tunai?", profileName(item.member_id) + " akan ditandai LUNAS untuk pembayaran tunai sebesar " + fmtRpSpace(item.amount) + " tanpa bukti transfer.", "Ya, Lunas Tunai", async () => {
          await dbUpdate("bill_items", id, { status: "lunas", paid_at: nowISO(), verified_at: nowISO(), verified_by: S.user.id, rejection_reason: "" });
          toast("Ditandai lunas (tunai)."); renderPage();
        });
        break;
      }
      case "bill-item-exempt": {
        const item = (S.data.bill_items || []).find(x => x.id === id);
        if (!item) break;
        confirmAction("Bebaskan Tagihan Anggota Ini?", profileName(item.member_id) + " dibebaskan dari tagihan ini (mis. sedang tidak tinggal di asrama).\nNominal menjadi Rp0. Sisa tagihan HANYA dibagi ulang bila Anda memilih tombol Bagi Ulang.", "Ya, Bebaskan", async () => {
          await dbUpdate("bill_items", id, { status: "bebas", is_exempt: true, exempt_original_amount: item.amount, amount: 0 });
          toast("Tagihan anggota dibebaskan."); renderPage();
        });
        break;
      }
      case "bill-item-unexempt": {
        const item = (S.data.bill_items || []).find(x => x.id === id);
        if (!item) break;
        const restore = Number(item.exempt_original_amount) || Number((billById(item.bill_id) || {}).per_member_amount) || 0;
        await dbUpdate("bill_items", id, { status: "belum_bayar", is_exempt: false, exempt_original_amount: 0, amount: restore });
        toast("Pembebasan dibatalkan. Nominal dikembalikan."); renderPage(); break;
      }
      case "bill-item-amount": {
        const item = (S.data.bill_items || []).find(x => x.id === id);
        const input = document.getElementById("amt-" + id);
        if (!item || !input) break;
        const newAmt = parseMoney(input.value);
        if (newAmt < 0) { toast("Nominal tidak valid.", true); break; }
        const delta = newAmt - (Number(item.amount) || 0);
        setBusy(el, true);
        await dbUpdate("bill_items", id, { amount: newAmt });
        const b = billById(item.bill_id);
        if (b && delta !== 0) await dbUpdate("bills", b.id, { rounding_surplus: (Number(b.rounding_surplus) || 0) + delta });
        toast("Nominal diubah. Selisih dicatat ke saldo kas."); renderPage(); break;
      }
      case "bill-add-member": {
        if (!isAdminView()) { toast("Hanya pengurus dalam mode Pengelola yang dapat menambahkan anggota ke tagihan.", true); break; }
        const b = billById(id);
        const sel = document.getElementById("add-bill-member");
        const amtInput = document.getElementById("add-bill-amount");
        if (!b || !sel || !amtInput) break;
        const memberId = sel.value;
        const member = profileById(memberId);
        if (!member) { toast("Pilih anggota terlebih dahulu.", true); break; }
        if ((S.data.bill_items || []).some(i => i.bill_id === b.id && i.member_id === memberId)) {
          toast("Anggota tersebut sudah ada di tagihan ini.", true); break;
        }
        const amount = parseMoney(amtInput.value);
        if (amount <= 0) { toast("Nominal tagihan harus lebih dari Rp0.", true); break; }
        setBusy(el, true);
        await dbInsert("bill_items", {
          bill_id: b.id, member_id: memberId, amount: amount, status: "belum_bayar",
          is_exempt: false, exempt_original_amount: 0, proof_url: null, proof_name: null,
          rejection_reason: "", paid_at: null, verified_at: null, verified_by: null
        });
        await dbUpdate("bills", b.id, {
          member_count: (Number(b.member_count) || 0) + 1,
          rounding_surplus: (Number(b.rounding_surplus) || 0) + amount
        });
        toast(member.full_name + " ditambahkan ke tagihan " + billTypeName(b.bill_type_id) + " sebesar " + fmtRpSpace(amount) + ".");
        renderPage();
        break;
      }
      case "bill-redistribute": await redistributeBill(id); break;
      case "bill-delete": {
        const b = billById(id);
        if (!b) break;
        confirmAction("Hapus Tagihan Ini?", "Tagihan " + billTypeName(b.bill_type_id) + " " + periodLabel(b.period) + " beserta seluruh rincian anggota & setoran penyedia akan dihapus permanen.", "Ya, Hapus Tagihan", async () => {
          await deleteBillCascade(id);
          if (S.ui.billDetailId === id) S.ui.billDetailId = null;
          toast("Tagihan dihapus."); renderPage();
        });
        break;
      }
      case "provider-open": { const b = billById(id); if (b) openProviderForm(b); break; }
      case "provider-receipt-view": {
        const p = (S.data.provider_payments || []).find(x => x.id === id);
        if (p && p.receipt_url) {
          const b = billById(p.bill_id);
          await openFileViewer(p.receipt_url, "provider-receipts", "Struk Setoran Penyedia", {
            subtitle: billTypeName(b ? b.bill_type_id : "") + " • " + fmtDate(p.payment_date) + " • " + fmtRpSpace(p.amount)
          });
        }
        break;
      }
      case "provider-delete":
        confirmAction("Hapus Catatan Setoran?", "Catatan setoran ke penyedia ini akan dihapus.", "Ya, Hapus", async () => {
          const p = (S.data.provider_payments || []).find(x => x.id === id);
          if (p) await deleteStoredFile(p.receipt_url, "provider-receipts");
          await dbDelete("provider_payments", id); toast("Setoran dihapus."); renderPage();
        }); break;
      case "export-png": {
        const period = S.ui.paymentTab === "rekap" ? S.ui.recapPeriod : S.ui.billPeriod;
        await exportRecapPng(period);
        break;
      }
      /* Pengumuman */
      case "announcement-close": closeAnnouncementPopup(); break;
      case "announcement-add": openAnnouncementForm(null); break;
      case "announcement-edit": {
        const a = (S.data.announcements || []).find(x => x.id === id);
        if (a) openAnnouncementForm(a);
        break;
      }
      case "announcement-toggle": {
        const a = (S.data.announcements || []).find(x => x.id === id);
        if (a) {
          await dbUpdate("announcements", id, { is_active: !a.is_active, updated_at: nowISO() });
          toast(a.is_active ? "Pengumuman dinonaktifkan." : "Pengumuman diaktifkan dan akan tampil sebagai popup.");
          renderPage();
        }
        break;
      }
      case "announcement-delete":
        confirmAction("Hapus Pengumuman?", "Pengumuman ini akan dihapus permanen dari papan pengumuman dan popup.", "Ya, Hapus", async () => {
          await dbDelete("announcements", id); toast("Pengumuman dihapus."); renderPage();
        });
        break;
      default:
        if (window.handlePage2Action) await window.handlePage2Action(action, el);
    }
  } catch (err) {
    console.error(err);
    toast(err.message || "Terjadi kesalahan. Silakan coba lagi.", true);
  }
});

/* ============================================================
   EVENT GLOBAL — submit formulir
   ============================================================ */
document.addEventListener("submit", async (e) => {
  const form = e.target.closest("form[data-form]");
  if (!form) return;
  e.preventDefault();
  const name = form.dataset.form;
  const fd = new FormData(form);
  const get = (k) => String(fd.get(k) || "").trim();
  const btn = form.querySelector("button[type=submit]");

  try {
    switch (name) {
      case "login":
        setBusy(btn, true);
        await doLogin(get("username"), String(fd.get("password") || ""));
        break;
      case "register": {
        const uname = get("username").toLowerCase();
        if (!/^[a-z0-9_.\-]{3,32}$/.test(uname)) throw new Error("Username hanya boleh huruf kecil, angka, titik, strip, atau underscore (3–32 karakter).");
        setBusy(btn, true);
        await registerUser({ full_name: get("full_name"), username: uname, phone: get("phone"), password: String(fd.get("password") || "") });
        toast("Pendaftaran diterima. Akun Anda menunggu konfirmasi ketua/admin sebelum dapat masuk.");
        authTab = "masuk";
        renderAuth();
        break;
      }
      case "member-save": {
        setBusy(btn, true);
        const idv = get("id");
        if (idv) {
          const target = profileById(idv);
          const patch = { full_name: get("full_name"), phone: get("phone"), status: get("status") || target.status, is_member: !!fd.get("is_member") };
          // Hanya ketua yang dapat mengubah peran; peran ketua tidak dapat diubah admin
          if (isKetua() && get("role") && target.role !== "ketua") patch.role = get("role");
          if (target.role === "ketua") delete patch.role;
          await dbUpdate("profiles", idv, patch);
          if (S.user && S.user.id === idv) Object.assign(S.user, patch);
          toast("Data anggota diperbarui.");
        } else {
          await adminCreateMember({
            full_name: get("full_name"), username: get("username").toLowerCase(),
            phone: get("phone"), password: String(fd.get("password") || ""),
            role: isKetua() ? (get("role") || "anggota") : "anggota",
            is_member: !!fd.get("is_member")
          });
          toast("Anggota baru berhasil ditambahkan dan dapat langsung masuk.");
        }
        closeModal(); renderPage(); break;
      }
      case "member-reset":
        setBusy(btn, true);
        await adminResetPassword(get("id"), String(fd.get("password") || ""));
        closeModal(); toast("Kata sandi berhasil direset. Sampaikan kata sandi baru kepada anggota."); break;
      case "rule-save": {
        setBusy(btn, true);
        const payload = { title: get("title"), category: get("category"), content: get("content"), sort_order: parseInt(get("sort_order") || "1", 10) || 1 };
        if (get("id")) await dbUpdate("rules", get("id"), payload);
        else await dbInsert("rules", Object.assign({}, payload, { created_by: S.user.id, created_at: nowISO() }));
        closeModal(); toast("Aturan disimpan."); renderPage(); break;
      }
      case "violation-save": {
        setBusy(btn, true);
        const member = profileById(get("member_id"));
        const vt = (S.data.violation_types || []).find(x => x.id === get("violation_type_id"));
        if (!member || !vt) throw new Error("Pilih anggota dan jenis pelanggaran terlebih dahulu.");
        await dbInsert("violations", {
          member_id: member.id, member_name: member.full_name,
          violation_type_id: vt.id, type_name: vt.name, points: Number(vt.points) || 0,
          violation_date: get("violation_date"), notes: get("notes"),
          created_by: S.user.id, created_at: nowISO()
        });
        closeModal(); toast("Pelanggaran tercatat: +" + vt.points + " poin untuk " + member.full_name + "."); renderPage(); break;
      }
      case "vtype-save": {
        setBusy(btn, true);
        const payload = { name: get("name"), points: parseInt(get("points") || "0", 10) || 0, description: get("description") };
        if (get("id")) await dbUpdate("violation_types", get("id"), payload);
        else await dbInsert("violation_types", Object.assign({}, payload, { is_active: true }));
        closeModal(); toast("Jenis pelanggaran disimpan."); renderPage(); break;
      }
      case "duty-save": {
        setBusy(btn, true);
        const payload = { day_of_week: parseInt(get("day_of_week"), 10), task: get("task"), member_id: get("member_id") || null };
        if (get("id")) await dbUpdate("duties", get("id"), payload);
        else await dbInsert("duties", payload);
        closeModal(); toast("Jadwal piket disimpan."); renderPage(); break;
      }
      case "activity-save": {
        setBusy(btn, true);
        const payload = { name: get("name"), activity_date: get("activity_date"), description: get("description") };
        if (get("id")) await dbUpdate("activities", get("id"), payload);
        else await dbInsert("activities", Object.assign({}, payload, { created_by: S.user.id, created_at: nowISO() }));
        closeModal(); toast("Kegiatan disimpan."); renderPage(); break;
      }
      case "self-leave": {
        setBusy(btn, true);
        await setAttendanceStatus(get("activity_id"), S.user.id, get("status"), { method: "mandiri", notes: get("notes") });
        closeModal(); toast("Pengajuan " + get("status") + " terkirim. Admin akan menindaklanjutinya."); renderPage(); break;
      }
      case "bill-create": {
        setBusy(btn, true);
        await createBill({
          bill_type_id: get("bill_type_id"), period: get("period"),
          tariff_amount: parseMoney(get("tariff_amount")),
          total_amount: parseMoney(get("total_amount")), due_date: get("due_date"), notes: get("notes")
        });
        closeModal(); toast("Tagihan berhasil dibuat dan dibagi ke anggota aktif."); renderPage(); break;
      }
      case "bill-pay": {
        setBusy(btn, true);
        const item = (S.data.bill_items || []).find(x => x.id === get("item_id"));
        if (!item) throw new Error("Tagihan tidak ditemukan.");
        const file = form.querySelector('input[name="proof"]').files[0];
        const verr = validatePaymentFile(file);
        if (verr) throw new Error(verr);
        const ref = await uploadPaymentProof(file, item.id);
        await dbUpdate("bill_items", item.id, {
          status: "menunggu", proof_url: ref, proof_name: file.name,
          paid_at: nowISO(), verified_at: null, verified_by: null, rejection_reason: ""
        });
        closeModal(); toast("Bukti pembayaran terkirim dan menunggu verifikasi admin."); renderPage(); break;
      }
      case "bill-reject": {
        setBusy(btn, true);
        await dbUpdate("bill_items", get("item_id"), {
          status: "ditolak", rejection_reason: get("reason"),
          verified_at: nowISO(), verified_by: S.user.id
        });
        closeModal(); toast("Pembayaran ditolak dengan alasan."); renderPage(); break;
      }
      case "provider-save": {
        setBusy(btn, true);
        const fileInput = form.querySelector('input[name="receipt"]');
        const file = fileInput && fileInput.files[0];
        let ref = null;
        if (file) {
          const verr = validatePaymentFile(file);
          if (verr) throw new Error(verr);
          ref = await uploadProviderReceipt(file);
        }
        await dbInsert("provider_payments", {
          bill_id: get("bill_id"), payment_date: get("payment_date"),
          amount: parseMoney(get("amount")), notes: get("notes"),
          receipt_url: ref, receipt_name: file ? file.name : null,
          created_by: S.user.id, created_at: nowISO()
        });
        closeModal(); toast("Setoran ke penyedia tercatat."); renderPage(); break;
      }
      case "change-password": {
        const np = String(fd.get("new_password") || "");
        const cp = String(fd.get("confirm_password") || "");
        if (np !== cp) throw new Error("Konfirmasi kata sandi baru tidak cocok.");
        if (np.length < 6) throw new Error("Kata sandi baru minimal 6 karakter.");
        setBusy(btn, true);
        await changeOwnPassword(String(fd.get("old_password") || ""), np);
        form.reset(); toast("Kata sandi berhasil diganti."); break;
      }
      case "announcement-save": {
        setBusy(btn, true);
        const payload = {
          title: get("title"), content: get("content"),
          is_active: !!fd.get("is_active")
        };
        if (get("id")) {
          // updated_at berubah -> sidik jari pengumuman berubah -> popup muncul lagi untuk semua pengguna
          await dbUpdate("announcements", get("id"), Object.assign({}, payload, { updated_at: nowISO() }));
        } else {
          const ts = nowISO();
          await dbInsert("announcements", Object.assign({}, payload, { created_by: S.user.id, created_at: ts, updated_at: ts }));
        }
        closeModal(); toast("Pengumuman disimpan dan akan tampil sebagai popup saat masuk."); renderPage(); break;
      }
      case "qris-save": {
        setBusy(btn, true);
        const typeId = get("bill_type_id");
        const fileInput = form.querySelector('input[name="qris_image"]');
        const file = fileInput && fileInput.files[0];
        const verr = validatePhotoFile(file);
        if (verr) throw new Error(verr);
        const ref = await uploadQrisImage(file, typeId);
        const existing = qrisSettingFor(typeId);
        if (existing) {
          if (existing.image_path && existing.image_path !== ref) await deleteStoredFile(existing.image_path, "qris-images");
          await dbUpdate("qris_settings", existing.id, {
            merchant_name: get("merchant_name"), image_path: ref, image_name: file.name, updated_at: nowISO()
          });
        } else {
          const ts = nowISO();
          await dbInsert("qris_settings", {
            bill_type_id: typeId, merchant_name: get("merchant_name"),
            image_path: ref, image_name: file.name,
            created_by: S.user.id, created_at: ts, updated_at: ts
          });
        }
        closeModal(); toast("QRIS " + billTypeName(typeId) + " disimpan. Anggota kini bisa mengunduhnya untuk membayar."); renderPage(); break;
      }
      default:
        if (window.handlePage2Form) await window.handlePage2Form(name, form, fd);
    }
  } catch (err) {
    console.error(err);
    toast(err.message || "Terjadi kesalahan. Silakan coba lagi.", true);
    setBusy(btn, false);
  }
});

/* ============================================================
   EVENT GLOBAL — change & input
   ============================================================ */
document.addEventListener("change", (e) => {
  const el = e.target.closest("[data-change]");
  if (el) {
    const act = el.dataset.change;
    if (act === "violation-type") {
      const vt = (S.data.violation_types || []).find(x => x.id === el.value);
      const box = document.getElementById("violation-points-preview");
      if (box) box.innerHTML = vt ? "Poin yang akan tercatat: <b>+" + fmtNum(vt.points) + " poin</b> (disalin ke catatan)" : "";
    } else if (act === "period-picker") {
      S.ui[el.dataset.key] = el.value || thisPeriod();
      renderPage();
    } else if (act === "bill-create-preview") {
      updateBillCreatePreview();
    } else if (act === "pay-file") {
      const f = el.files && el.files[0];
      const label = document.getElementById("pay-file-name");
      if (f) {
        const err = validatePaymentFile(f);
        if (err) { toast(err, true); el.value = ""; if (label) label.textContent = "Ketuk untuk memilih berkas"; return; }
        if (label) label.textContent = "📄 " + f.name + " (" + Math.round(f.size / 1024) + " KB)";
      }
    } else if (act === "qris-file") {
      const f = el.files && el.files[0];
      const label = document.getElementById("qris-file-name");
      if (f) {
        const err = validatePhotoFile(f);
        if (err) { toast(err, true); el.value = ""; return; }
        if (label) label.textContent = "📱 " + f.name + " (" + Math.round(f.size / 1024) + " KB)";
      }
    } else if (act === "provider-file") {
      const f = el.files && el.files[0];
      const label = document.getElementById("provider-file-name");
      if (f) {
        const err = validatePaymentFile(f);
        if (err) { toast(err, true); el.value = ""; return; }
        if (label) label.textContent = "📄 " + f.name + " (" + Math.round(f.size / 1024) + " KB)";
      }
    }
    return;
  }
});
const refocusSearch = debounce(() => {}, 10);
document.addEventListener("input", (e) => {
  const el = e.target;
  if (el.classList && el.classList.contains("input-money")) {
    const start = el.selectionStart;
    el.value = moneyInputFormat(el.value);
    // jaga posisi kursor sebisa mungkin di akhir
    try { el.setSelectionRange(el.value.length, el.value.length); } catch (err) {}
    if (el.dataset.change === "bill-create-preview") updateBillCreatePreview();
    return;
  }
  const searchEl = e.target.closest ? e.target.closest("[data-search]") : null;
  if (searchEl) {
    const key = searchEl.dataset.search;
    if (key === "member") S.ui.memberQuery = searchEl.value;
    else if (key === "rule") S.ui.ruleQuery = searchEl.value;
    clearTimeout(searchEl.__debounceT);
    searchEl.__debounceT = setTimeout(() => {
      renderPage().then(() => {
        const again = document.querySelector('[data-search="' + key + '"]');
        if (again) { again.focus(); try { again.setSelectionRange(again.value.length, again.value.length); } catch (err) {} }
      });
    }, 320);
  }
});

/* ============================================================
   BOOT
   ============================================================ */
async function boot() {
  initStore();
  const root = document.getElementById("root");
  const fromHash = pageFromHash();
  if (fromHash && canAccess(fromHash)) S.page = fromHash;

  if (S.mode === "demo") {
    let saved = null;
    try { saved = localStorage.getItem("asramaku-demo-user"); } catch (e) {}
    if (saved) {
      const prof = S.data.profiles.find(p => p.username === saved);
      if (prof && prof.status === "aktif") {
        S.user = prof;
        await loadAll();
        renderApp();
        return;
      }
    }
    renderAuth();
    return;
  }

  root.innerHTML = '<div class="spinner"></div><p class="center muted small">Memuat AL-MUFIDAH…</p>';
  try {
    const user = await restoreSession();
    if (user) {
      if (user.status === "pending") {
        renderBlocked("Menunggu Konfirmasi", "Pendaftaran akun @" + user.username + " sedang menunggu persetujuan ketua/admin. Silakan hubungi pengurus apabila sudah lama menunggu.");
        return;
      }
      if (user.status === "nonaktif") {
        renderBlocked("Akun Nonaktif", "Akun @" + user.username + " telah dinonaktifkan oleh pengurus. Silakan hubungi ketua asrama apabila ini kekeliruan.");
        return;
      }
      await loadAll();
      renderApp();
      return;
    }
  } catch (e) {
    console.warn(e);
  }
  renderAuth();
}
window.addEventListener("hashchange", () => {
  const p = pageFromHash();
  if (p && S.user && canAccess(p) && p !== S.page) { S.page = p; renderPage(); }
});
document.addEventListener("DOMContentLoaded", boot);

