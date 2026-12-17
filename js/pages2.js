/* ============================================================
   Halaman Piket, Absen (kamera+GPS), Pembayaran, Ganti Sandi,
   dan Panduan. Dipakai oleh js/app.js (router & event global).
   ============================================================ */
"use strict";

/* ============================================================
   PIKET
   ============================================================ */
function memberSelectOptions(selectedId) {
  let h = '<option value="">-- Pilih anggota --</option>';
  activeMembers().forEach(p => {
    h += '<option value="' + p.id + '"' + (p.id === selectedId ? " selected" : "") + ">" + esc(p.full_name) + "</option>";
  });
  return h;
}
function renderPiket() {
  const admin = isAdminView();
  const dow = todayDow();
  const mineOnly = S.ui.dutyMineOnly && !admin;
  let h = pageHead("Jadwal Piket", "Senin sampai Minggu — kebersihan tanggung jawab bersama");
  if (admin) {
    h += '<div class="flex gap-8 wrap mt-16">' +
      '<button class="btn btn-primary btn-sm flex-1" data-action="duty-add">＋ Tambah Jadwal</button>' +
      '<button class="btn btn-gold btn-sm flex-1" data-action="duty-random">🎲 Bagikan Acak Merata</button></div>' +
      '<div class="alert blue mt-12"><span class="ic">🎲</span><div><b>Bagikan Acak Merata</b> mengacak anggota aktif dan membagi seluruh slot piket secara bergiliran, sehingga selisih jumlah piket antaranggota maksimal 1.</div></div>';
  } else {
    h += '<div class="mt-16"><button class="chip ' + (mineOnly ? "active" : "") + '" data-action="duty-mine-toggle">🧹 ' + (mineOnly ? "Menampilkan piket saya saja" : "Tampilkan piket saya saja") + "</button></div>";
  }

  for (let d = 1; d <= 7; d++) {
    let rows = (S.data.duties || []).filter(x => Number(x.day_of_week) === d);
    if (mineOnly) rows = rows.filter(x => x.member_id === S.user.id);
    const isToday = d === dow;
    h += '<div class="day-card' + (isToday ? " today" : "") + '"><div class="day-head">' +
      '<span style="font-size:21px">' + (d === 6 || d === 7 ? "🌿" : "🧹") + "</span>" +
      '<span class="day-name">' + HARI[d - 1] + "</span>" +
      (isToday ? '<span class="badge b-gold">Hari Ini</span>' : "") +
      (admin ? '<button class="btn btn-ghost btn-xs" style="margin-left:auto" data-action="duty-add-day" data-day="' + d + '">＋ Tugas</button>' : "") +
      "</div>";
    if (!rows.length) h += '<p class="small muted">' + (mineOnly ? "Anda tidak piket di hari ini." : "Belum ada tugas di hari ini.") + "</p>";
    else h += rows.map(x => {
      const m = profileById(x.member_id);
      const mine = S.user && x.member_id === S.user.id;
      return '<div class="duty-row' + (mine ? " mine-row" : "") + '">' + avatarHtml(m, "sm") +
        '<div class="flex-1" style="min-width:0"><div class="row-title" style="white-space:normal">' + esc(m ? m.full_name : "Belum ditentukan") +
        (mine ? ' <span class="badge b-pine no-dot">SAYA</span>' : "") + '</div><div class="row-sub" style="white-space:normal">' + esc(x.task) + "</div></div>" +
        (admin ? '<button class="btn btn-ghost btn-xs" data-action="duty-edit" data-id="' + x.id + '">✎</button><button class="btn btn-danger btn-xs" data-action="duty-delete" data-id="' + x.id + '">Hapus</button>' : "") +
        "</div>";
    }).join("");
    h += "</div>";
  }

  if (admin) {
    const counts = {};
    (S.data.duties || []).forEach(x => { if (x.member_id) counts[x.member_id] = (counts[x.member_id] || 0) + 1; });
    const totalSlots = (S.data.duties || []).length;
    const members = activeMembers().slice().sort((a, b) => (counts[b.id] || 0) - (counts[a.id] || 0));
    const max = Math.max(1, ...members.map(m => counts[m.id] || 0));
    h += '<div class="section-head"><div><h2>Distribusi Piket</h2><div class="sub">' + totalSlots + " slot tugas minggu ini</div></div></div>" +
      '<div class="card">' + (members.length ? members.map(m =>
        '<div class="rank-row">' + avatarHtml(m, "sm") + '<div class="flex-1" style="min-width:0"><div class="row-title">' + esc(m.full_name) + "</div>" +
        '<div class="rank-bar"><div style="width:' + Math.round(((counts[m.id] || 0) / max) * 100) + '%"></div></div></div>' +
        '<span class="badge b-gray no-dot">' + (counts[m.id] || 0) + "× piket</span></div>").join("")
        : '<p class="muted small">Belum ada anggota aktif.</p>') + "</div>";
  }
  return h;
}
function openDutyForm(duty, presetDay) {
  const d = duty || { day_of_week: presetDay || todayDow(), task: "", member_id: "" };
  openModal(
    sheetHead(duty ? "Ubah Jadwal Piket" : "Tambah Jadwal Piket") +
    '<form data-form="duty-save"><input type="hidden" name="id" value="' + (duty ? duty.id : "") + '">' +
      '<div class="field"><label>Hari</label><select class="input" name="day_of_week">' +
        HARI.map((hn, i) => '<option value="' + (i + 1) + '"' + (Number(d.day_of_week) === i + 1 ? " selected" : "") + ">" + hn + "</option>").join("") + "</select></div>" +
      '<div class="field"><label>Tugas</label><input class="input" name="task" required list="task-suggestions" value="' + esc(d.task) + '" placeholder="cth. Menyapu teras">' +
        '<datalist id="task-suggestions">' +
        ["Menyapu teras & halaman depan", "Membersihkan dapur", "Mengepel lorong & ruang tengah", "Membersihkan kamar mandi & WC", "Membuang sampah", "Membersihkan dapur & tempat cuci", "Kerja bakti lingkungan asrama"]
          .map(t => '<option value="' + esc(t) + '">').join("") +
        "</datalist></div>" +
      '<div class="field"><label>Anggota</label><select class="input" name="member_id" required>' + memberSelectOptions(d.member_id) + "</select></div>" +
      '<button class="btn btn-primary btn-block" type="submit">Simpan Jadwal</button></form>'
  );
}
function shuffled(arr) {
  const a = arr.slice();
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    const tmp = a[i]; a[i] = a[j]; a[j] = tmp;
  }
  return a;
}
function askRandomizeDuties() {
  const slots = (S.data.duties || []).slice().sort((a, b) => a.day_of_week - b.day_of_week);
  const members = activeMembers();
  if (!slots.length) { toast("Belum ada slot piket. Tambahkan tugas terlebih dahulu.", true); return; }
  if (!members.length) { toast("Belum ada anggota aktif.", true); return; }
  const pool = shuffled(members);
  const counts = {};
  const assignment = slots.map((s, i) => {
    const m = pool[i % pool.length];
    counts[m.id] = (counts[m.id] || 0) + 1;
    return { slot: s, member: m };
  });
  const summary = members.map(m => "• " + m.full_name + ": " + (counts[m.id] || 0) + "×").join("\n");
  confirmAction("🎲 Bagikan Piket Secara Acak & Merata?",
    "Seluruh " + slots.length + " slot piket akan diacak ulang dan dibagi merata ke " + members.length + " anggota aktif:\n" + summary + "\n\nJadwal piket manual saat ini akan diganti. Lanjutkan?",
    "Ya, Acak Merata",
    async () => {
      try {
        for (const a of assignment) await dbUpdate("duties", a.slot.id, { member_id: a.member.id });
        toast("Piket berhasil dibagikan secara acak dan merata.");
        renderPage();
      } catch (e) { toast("Gagal membagikan piket: " + e.message, true); }
    });
}

/* ============================================================
   ABSEN KEGIATAN
   ============================================================ */
function activityById(id) { return (S.data.activities || []).find(a => a.id === id) || null; }
function attendanceOf(activityId, memberId) {
  return (S.data.attendance || []).find(a => a.activity_id === activityId && a.member_id === memberId) || null;
}
function renderAbsen() {
  const admin = isAdminView();
  let h = pageHead("Absen Kegiatan", admin ? "Buat kegiatan, catat kehadiran, dan lihat rekap" : "Kehadiran Anda dan absen mandiri berfoto GPS");

  const acts = (S.data.activities || []).slice().sort((a, b) => String(b.activity_date).localeCompare(String(a.activity_date)));
  const upcoming = acts.filter(a => String(a.activity_date).slice(0, 10) > todayISO());
  const todayActs = acts.filter(a => String(a.activity_date).slice(0, 10) === todayISO());
  const pastActs = acts.filter(a => String(a.activity_date).slice(0, 10) < todayISO());

  const section = (title, sub, list) => {
    if (!list.length) return "";
    let s = '<div class="section-head"><div><h2>' + title + '</h2><div class="sub">' + sub + "</div></div></div>";
    s += list.map(a => {
      const mine = attendanceOf(a.id, S.user.id);
      const detailOpen = S.ui.activityDetailId === a.id;
      const hadirCount = (S.data.attendance || []).filter(x => x.activity_id === a.id && x.status === "hadir").length;
      let c = '<div class="card"><div class="flex" style="gap:11px;align-items:flex-start">' +
        '<div class="icon-tile ' + (String(a.activity_date).slice(0, 10) === todayISO() ? "gold" : "") + '">📅</div>' +
        '<div class="flex-1" style="min-width:0"><div class="row-title" style="white-space:normal;font-size:15.5px">' + esc(a.name) + "</div>" +
        '<div class="small muted">' + esc(dayNameLong(a.activity_date)) + " • " + esc(fmtDate(a.activity_date)) + "</div>" +
        (a.description ? '<div class="small muted mt-8">' + esc(a.description) + "</div>" : "") +
        '<div class="flex gap-8 wrap mt-8">' +
          (admin ? '<span class="badge b-green no-dot">✓ ' + hadirCount + " hadir</span>" : attendBadge(mine ? mine.status : null)) +
          (mine && mine.method === "mandiri" ? '<span class="badge b-blue no-dot">📍 Foto GPS</span>' : "") +
          (String(a.activity_date).slice(0, 10) === todayISO() ? '<span class="badge b-gold">Hari ini</span>' : "") +
        "</div></div></div>";

      if (admin) {
        c += '<div class="flex gap-8 wrap mt-12">' +
          '<button class="btn btn-primary btn-sm flex-1" data-action="activity-detail" data-id="' + a.id + '">' + (detailOpen ? "Tutup Daftar" : "📋 Isi Absen") + "</button>" +
          '<button class="btn btn-ghost btn-sm" data-action="activity-edit" data-id="' + a.id + '">✎</button>' +
          '<button class="btn btn-danger btn-sm" data-action="activity-delete" data-id="' + a.id + '">Hapus</button></div>';
      } else {
        const isToday = String(a.activity_date).slice(0, 10) === todayISO();
        c += '<div class="flex gap-8 wrap mt-12">';
        if (isToday && (!mine || mine.status !== "hadir")) {
          c += '<button class="btn btn-gold btn-sm flex-1" data-action="self-attendance" data-id="' + a.id + '">📍 Absen Mandiri (Foto + GPS)</button>';
        }
        if (isToday && !mine) {
          c += '<button class="btn btn-ghost btn-sm" data-action="self-leave" data-id="' + a.id + '">Ajukan Izin / Sakit</button>';
        } else if (isToday && mine && mine.status !== "hadir") {
          c += '<button class="btn btn-ghost btn-sm" data-action="self-attendance" data-id="' + a.id + '">📍 Absen Hadir (Foto + GPS)</button>';
        }
        if (mine && mine.photo_url) {
          c += '<button class="btn btn-soft btn-sm" data-action="att-photo-view" data-id="' + mine.id + '">🖼️ Foto Saya</button>';
        }
        c += "</div>";
        if (mine && mine.photo_url && mine.photo_expires_at) {
          c += '<p class="tiny muted mt-8">Foto GPS akan terhapus otomatis pada ' + esc(fmtDate(mine.photo_expires_at)) + " (riwayat absen tetap tercatat).</p>";
        }
      }
      if (admin && detailOpen) c += renderActivityDetail(a);
      c += "</div>";
      return c;
    }).join("");
    return s;
  };

  h += section("Hari Ini 🎯", "Kegiatan yang berlangsung hari ini", todayActs);
  h += section("Mendatang 🔜", "Kegiatan yang akan datang", upcoming);
  h += section("Riwayat Kegiatan", "Kegiatan yang sudah berlangsung", pastActs);
  if (!acts.length) h += emptyState("📅", "Belum ada kegiatan", admin ? "Buat kegiatan pertama dengan tombol + di bawah." : "Kegiatan akan diumumkan oleh pengurus.");

  if (!admin) {
    const recap = attendanceRecapFor(S.user.id);
    h += '<div class="section-head"><div><h2>Rekap Kehadiran Saya</h2><div class="sub">dari ' + recap.total + " kegiatan yang sudah berlangsung</div></div></div>" +
      '<div class="card"><div class="flex" style="align-items:baseline;gap:8px"><span class="serif" style="font-size:32px;font-weight:700;color:var(--pine)">' + recap.persen + '%</span><span class="muted small">hadir</span></div>' +
      '<div class="progress"><div style="width:' + recap.persen + '%"></div></div>' +
      '<div class="flex gap-12 wrap mt-12"><span class="badge b-green">Hadir ' + recap.hadir + '</span><span class="badge b-blue">Izin ' + recap.izin + '</span><span class="badge b-purple">Sakit ' + recap.sakit + '</span><span class="badge b-red">Alpa ' + recap.alpa + "</span></div></div>";
  } else {
    const members = activeMembers().slice().sort((x, y) => attendanceRecapFor(y.id).persen - attendanceRecapFor(x.id).persen);
    h += '<div class="section-head"><div><h2>Rekap Kehadiran per Anggota</h2><div class="sub">persentase dari kegiatan yang sudah berlangsung</div></div></div>' +
      '<div class="card">' + (members.length ? members.map(m => {
        const r = attendanceRecapFor(m.id);
        return '<div class="rank-row">' + avatarHtml(m, "sm") +
          '<div class="flex-1" style="min-width:0"><div class="row-title">' + esc(m.full_name) + '</div>' +
          '<div class="small muted">Hadir ' + r.hadir + " • Izin " + r.izin + " • Sakit " + r.sakit + " • Alpa " + r.alpa + "</div>" +
          '<div class="rank-bar"><div style="width:' + r.persen + '%"></div></div></div>' +
          '<span class="badge ' + (r.persen >= 80 ? "b-green" : r.persen >= 50 ? "b-amber" : "b-red") + ' no-dot">' + r.persen + "%</span></div>";
      }).join("") : '<p class="muted small">Belum ada anggota aktif.</p>') + "</div>";
    h += '<div class="card mt-12"><div class="flex" style="align-items:center;gap:10px"><span style="font-size:20px">🧹</span><div class="small flex-1"><b>Foto absen mandiri (GPS)</b> otomatis terhapus 7 hari setelah absen agar hemat penyimpanan. Riwayat status tetap tercatat.</div>' +
      '<button class="btn btn-ghost btn-sm" data-action="att-cleanup">Bersihkan Sekarang</button></div></div>';
    h += '<button class="fab" data-action="activity-add" aria-label="Buat kegiatan">＋</button>';
  }
  return h;
}
function renderActivityDetail(activity) {
  const members = activeMembers();
  const statuses = [["hadir", "Hadir"], ["izin", "Izin"], ["sakit", "Sakit"], ["alpa", "Alpa"]];
  let h = '<div class="divider"></div><div class="flex" style="align-items:center;gap:8px;flex-wrap:wrap">' +
    '<div class="flex-1" style="min-width:150px"><b style="font-size:14px">Daftar Hadir</b><div class="tiny muted">Ketuk status untuk mencatat</div></div>' +
    '<button class="btn btn-gold btn-sm" data-action="activity-mark-all" data-id="' + activity.id + '">✓ Tandai Semua Hadir</button></div>';
  h += members.map(m => {
    const att = attendanceOf(activity.id, m.id);
    const cur = att ? att.status : "";
    return '<div class="attend-row"><div class="flex" style="align-items:center;gap:9px">' + avatarHtml(m, "sm") +
      '<div class="flex-1" style="min-width:0"><div class="row-title">' + esc(m.full_name) + "</div>" +
      '<div class="tiny muted">' + (att ? ((att.method === "mandiri" && att.photo_url) ? "📍 mandiri (foto GPS)" : att.method === "mandiri" ? "diajukan mandiri" : "dicatat admin") + " • " + fmtDateTime(att.checked_at) : "belum dicatat") + "</div></div>" +
      (att && att.photo_url ? '<button class="icon-btn-link" data-action="att-photo-view" data-id="' + att.id + '" title="Lihat foto GPS">🖼️</button>'
        : att && att.method === "mandiri" ? '<span class="badge b-gray no-dot">Foto terhapus</span>' : "") +
      "</div>" +
      '<div class="status-seg mt-8">' + statuses.map(s =>
        '<button type="button" data-action="att-set" data-activity="' + activity.id + '" data-member="' + m.id + '" data-status="' + s[0] + '" class="' + (cur === s[0] ? "sel-" + s[0] : "") + '">' + s[1] + "</button>").join("") +
      "</div>" +
      (att && att.notes ? '<div class="tiny muted mt-8">“' + esc(att.notes) + '”</div>' : "") +
      "</div>";
  }).join("");
  return h;
}
function openActivityForm(act) {
  const a = act || { name: "", activity_date: todayISO(), description: "" };
  openModal(
    sheetHead(act ? "Ubah Kegiatan" : "Buat Kegiatan Baru") +
    '<form data-form="activity-save"><input type="hidden" name="id" value="' + (act ? act.id : "") + '">' +
      '<div class="field"><label>Nama Kegiatan</label><input class="input" name="name" required value="' + esc(a.name) + '" placeholder="cth. Kerja Bakti Minggu Pagi"></div>' +
      '<div class="field"><label>Tanggal</label><input class="input" type="date" name="activity_date" required value="' + esc(String(a.activity_date).slice(0, 10)) + '"></div>' +
      '<div class="field"><label>Keterangan</label><input class="input" name="description" value="' + esc(a.description || "") + '" placeholder="Opsional"></div>' +
      '<button class="btn btn-primary btn-block" type="submit">Simpan Kegiatan</button></form>'
  );
}
async function setAttendanceStatus(activityId, memberId, status, opts) {
  opts = opts || {};
  const existing = attendanceOf(activityId, memberId);
  const row = {
    activity_id: activityId, member_id: memberId, status: status,
    notes: opts.notes !== undefined ? opts.notes : (existing ? existing.notes || "" : ""),
    method: opts.method || "admin",
    checked_at: nowISO(), created_by: S.user.id
  };
  if (opts.photo_url !== undefined) row.photo_url = opts.photo_url;
  if (opts.photo_expires_at !== undefined) row.photo_expires_at = opts.photo_expires_at;
  if (opts.latitude !== undefined) row.latitude = opts.latitude;
  if (opts.longitude !== undefined) row.longitude = opts.longitude;
  if (opts.accuracy !== undefined) row.accuracy = opts.accuracy;
  await dbUpsertAttendance(row);
}
async function markAllPresent(activityId) {
  const members = activeMembers();
  for (const m of members) {
    const ex = attendanceOf(activityId, m.id);
    if (ex && ex.status === "hadir" && ex.method === "mandiri") continue;
    await setAttendanceStatus(activityId, m.id, "hadir", {});
  }
  toast("Seluruh anggota aktif ditandai hadir.");
  renderPage();
}
async function submitSelfAttendance(activity, result) {
  // result: {dataUrl, lat, lng, accuracy}
  const expires = new Date(Date.now() + 7 * 86400000).toISOString();
  const photoRef = await uploadAttendancePhoto(result.dataUrl, activity.id);
  await setAttendanceStatus(activity.id, S.user.id, "hadir", {
    method: "mandiri", notes: "Absen mandiri (foto GPS)",
    photo_url: photoRef, photo_expires_at: expires,
    latitude: result.lat, longitude: result.lng, accuracy: result.accuracy
  });
  toast("Absen berhasil terkirim. Foto akan terhapus otomatis setelah 7 hari.");
}
function openSelfLeaveForm(activity) {
  openModal(
    sheetHead("Ajukan Izin / Sakit", activity.name + " • " + fmtDate(activity.activity_date)) +
    '<form data-form="self-leave"><input type="hidden" name="activity_id" value="' + activity.id + '">' +
      '<div class="field"><label>Status</label><select class="input" name="status"><option value="izin">Izin</option><option value="sakit">Sakit</option></select></div>' +
      '<div class="field"><label>Alasan</label><textarea class="input" name="notes" placeholder="cth. Ada keperluan keluarga"></textarea></div>' +
      '<button class="btn btn-primary btn-block" type="submit">Kirim Pengajuan</button></form>'
  );
}

/* ============================================================
   PEMBAYARAN
   ============================================================ */
function billsSorted(period) {
  return billsForPeriod(period).slice().sort((a, b) => billTypeName(a.bill_type_id).localeCompare(billTypeName(b.bill_type_id)));
}
function recapCardsHtml(recap, period) {
  return '<div class="kas-box"><div class="label">Saldo Kas — ' + esc(periodLabel(period)) + " (pembulatan &amp; penyesuaian)</div>" +
    '<div class="amount">' + fmtRpSpace(recap.saldoKas) + "</div>" +
    '<div class="small" style="color:#BCD2C4">Selisih pembulatan ke Rp500 terdekat dicatat di sini dan dapat dipakai untuk kekurangan bulan berikutnya.</div></div>' +
    '<div class="stat-grid" style="margin-top:12px">' +
    statCard("Total Tagihan", fmtRpSpace(recap.totalTagihan), recap.jumlahTagihan + " jenis tagihan", "") +
    statCard("Terkumpul (Lunas)", fmtRpSpace(recap.terkumpul), "dari anggota", "") +
    statCard("Belum Dibayar", fmtRpSpace(recap.belum), "termasuk yang ditolak", recap.belum ? "danger" : "") +
    statCard("Sudah Disetor", fmtRpSpace(recap.disetor), "ke penyedia (BULOG & WIFI DLL)", "") +
    "</div>" +
    (recap.menunggu ? '<div class="alert amber mt-12"><span class="ic">⏳</span><div><b>' + fmtRpSpace(recap.menunggu) + "</b> pembayaran menunggu verifikasi admin.</div></div>" : "") +
    (recap.dibebaskan ? '<div class="alert blue mt-12"><span class="ic">💙</span><div><b>' + fmtRpSpace(recap.dibebaskan) + "</b> nominal telah dibebaskan admin atas persetujuan pengurus.</div></div>" : "");
}
async function renderPembayaran() {
  const admin = isAdminView();
  const tab = S.ui.paymentTab;
  let h = pageHead("Pembayaran Bulanan", admin ? "Tagihan BULOG & WIFI DLL — kelola, verifikasi, dan setor" : "Rincian iuran Anda dan rekap transparan untuk seluruh anggota") +
    '<div class="seg mt-16">' +
      '<button data-action="payment-tab" data-tab="tagihan" class="' + (tab === "tagihan" ? "active" : "") + '">💳 ' + (admin ? "Kelola Tagihan" : "Tagihan Saya") + "</button>" +
      '<button data-action="payment-tab" data-tab="rekap" class="' + (tab === "rekap" ? "active" : "") + '">📊 Rekap Bulanan</button>' +
    "</div>";
  if (tab === "rekap") h += await renderRekapSection(admin);
  else h += admin ? renderAdminTagihan() : renderMemberTagihan();
  return h;
}
function periodPickerHtml(uiKey, current) {
  return '<div class="field"><label>Bulan</label><input class="input" type="month" value="' + esc(current) + '" data-change="period-picker" data-key="' + uiKey + '"></div>';
}
function renderAdminTagihan() {
  const period = S.ui.billPeriod;
  const recap = computeRecap(period);
  const bills = billsSorted(period);
  const menunggu = (S.data.bill_items || []).filter(i => i.status === "menunggu");

  let h = '<div class="card mt-12">' + periodPickerHtml("billPeriod", period) +
    '<div class="flex gap-8 wrap"><button class="btn btn-primary btn-sm flex-1" data-action="bill-create-open">＋ Buat Tagihan Bulan Ini</button>' +
    '<button class="btn btn-ghost btn-sm" data-action="export-png">⬇️ Ekspor PNG</button></div>' +
    '<p class="hint mt-8">Satu jenis tagihan hanya boleh dibuat <b>sekali per bulan</b>. Tarif yang Anda isi diratakan sama ke semua anggota asrama aktif dan langsung tercatat sebagai tagihan individu masing-masing; total dari penyedia boleh dikosongkan.</p></div>';
  h += '<div class="mt-12">' + recapCardsHtml(recap, period) + "</div>";
  h += renderQrisAdminCards();

  if (menunggu.length) {
    h += '<div class="section-head"><div><h2>Menunggu Verifikasi ⏳</h2><div class="sub">' + menunggu.length + " bukti perlu diperiksa</div></div></div>" +
      '<div class="card">' + menunggu.map(i => {
        const m = profileById(i.member_id); const b = billById(i.bill_id);
        return '<div class="row-item">' + avatarHtml(m, "sm") +
          '<div class="row-main"><div class="row-title">' + esc(m ? m.full_name : "-") + '</div>' +
          '<div class="row-sub">' + esc(billTypeName(b ? b.bill_type_id : "")) + " " + esc(b ? periodLabel(b.period) : "") + " • <b>" + fmtRpSpace(i.amount) + "</b></div></div>" +
          '<button class="btn btn-gold btn-xs" data-action="bill-open" data-id="' + (b ? b.id : "") + '">Periksa</button></div>';
      }).join("") + "</div>";
  }

  h += '<div class="section-head"><div><h2>Tagihan ' + esc(periodLabel(period)) + "</h2></div></div>";
  if (!bills.length) h += emptyState("💳", "Belum ada tagihan di bulan ini", "Buat tagihan BULOG atau WIFI DLL dengan tombol di atas.");
  else h += bills.map(b => {
    const items = (S.data.bill_items || []).filter(i => i.bill_id === b.id);
    const lunas = items.filter(i => i.status === "lunas");
    const terkumpul = lunas.reduce((s, i) => s + (Number(i.amount) || 0), 0);
    const persen = b.total_amount ? Math.min(100, Math.round((terkumpul / Math.max(1, items.filter(i => i.status !== "bebas").reduce((s, i) => s + (Number(i.amount) || 0), 0))) * 100)) : 0;
    const disetor = (S.data.provider_payments || []).filter(p => p.bill_id === b.id).reduce((s, p) => s + (Number(p.amount) || 0), 0);
    const over = isPast(b.due_date) && terkumpul < b.total_amount;
    return '<div class="card bill-card' + (over ? " overdue" : persen >= 100 ? " done" : "") + '">' +
      '<div class="flex" style="align-items:flex-start;gap:10px"><div class="flex-1">' +
        '<div style="font-weight:800;font-size:16px">🌾 ' + esc(billTypeName(b.bill_type_id)) + ' <span class="muted" style="font-weight:600;font-size:12px">' + esc(periodLabel(b.period)) + "</span></div>" +
        '<div class="small muted">Jatuh tempo ' + fmtDate(b.due_date) + (over ? ' • <b style="color:var(--red)">LEWAT</b>' : "") + "</div></div>" +
        '<span class="badge ' + (persen >= 100 ? "b-green" : over ? "b-red" : "b-amber") + '">' + persen + "% lunas</span></div>" +
      '<div class="kv"><span class="k">Total tagihan</span><span class="v">' + fmtRpSpace(b.total_amount) + '</span></div>' +
      '<div class="kv"><span class="k">Per anggota</span><span class="v">' + fmtRpSpace(b.per_member_amount) + " × " + b.member_count + " anggota</span></div>" +
      '<div class="kv"><span class="k">Terkumpul</span><span class="v" style="color:var(--green)">' + fmtRpSpace(terkumpul) + '</span></div>' +
      '<div class="kv"><span class="k">Sudah disetor</span><span class="v">' + fmtRpSpace(disetor) + '</span></div>' +
      '<div class="kv"><span class="k">Saldo kas / selisih</span><span class="v" style="color:var(--gold)">' + fmtRpSpace(b.rounding_surplus) + "</span></div>" +
      '<div class="progress"><div style="width:' + persen + '%"></div></div>' +
      '<div class="flex gap-8 wrap mt-12"><button class="btn btn-primary btn-sm flex-1" data-action="bill-open" data-id="' + b.id + '">Rincian Anggota</button>' +
      '<button class="btn btn-ghost btn-sm" data-action="provider-open" data-id="' + b.id + '">🧾 Setor ke Penyedia</button></div></div>';
  }).join("");

  // tunggakan lintas bulan
  const arrears = (S.data.bill_items || []).filter(i => itemIsOverdue(i));
  if (arrears.length) {
    h += '<div class="section-head"><div><h2>Tunggakan ⚠️</h2><div class="sub">Lewat jatuh tempo dari bulan-bulan sebelumnya &amp; bulan ini</div></div></div>' +
      '<div class="card age-alert">' + arrears.slice(0, 12).map(i => {
        const m = profileById(i.member_id); const b = billById(i.bill_id);
        return '<div class="row-item">' + avatarHtml(m, "sm") + '<div class="row-main"><div class="row-title">' + esc(m ? m.full_name : "-") + '</div>' +
          '<div class="row-sub">' + esc(billTypeName(b ? b.bill_type_id : "")) + " " + esc(b ? periodLabel(b.period) : "") + " • tempo " + esc(b ? fmtDate(b.due_date) : "") + '</div></div>' +
          '<b style="color:var(--red)">' + fmtRpSpace(i.amount) + '</b> <button class="btn btn-ghost btn-xs" data-action="bill-open" data-id="' + (b ? b.id : "") + '">Buka</button></div>';
      }).join("") + "</div>";
  }

  if (S.ui.billDetailId) h += renderBillDetail(S.ui.billDetailId);
  return h;
}
function itemsForBill(billId) {
  return (S.data.bill_items || []).filter(i => i.bill_id === billId).slice()
    .sort((a, b) => profileName(a.member_id).localeCompare(profileName(b.member_id)));
}
function renderBillDetail(billId) {
  const b = billById(billId);
  if (!b) return "";
  const items = itemsForBill(billId);
  const bebasCount = items.filter(i => i.status === "bebas").length;
  const disetor = (S.data.provider_payments || []).filter(p => p.bill_id === billId);
  let h = '<div class="section-head" id="bill-detail"><div><h2>Rincian ' + esc(billTypeName(b.bill_type_id)) + " — " + esc(periodLabel(b.period)) + '</h2><div class="sub">Total ' + fmtRpSpace(b.total_amount) + " • tempo " + fmtDate(b.due_date) + "</div></div>" +
    '<button class="btn btn-ghost btn-sm" data-action="bill-close-detail">Tutup</button></div>';

  h += '<div class="card"><div class="kv"><span class="k">Nominal awal per anggota</span><span class="v">' + fmtRpSpace(b.per_member_amount) + '</span></div>' +
    '<div class="kv"><span class="k">Saldo kas / selisih</span><span class="v" style="color:var(--gold)">' + fmtRpSpace(b.rounding_surplus) + '</span></div>' +
    '<div class="kv"><span class="k">Anggota dibebaskan</span><span class="v">' + bebasCount + " orang</span></div>" +
    (bebasCount ? '<button class="btn btn-gold btn-block mt-12" data-action="bill-redistribute" data-id="' + b.id + '">🔄 Bagi Ulang Tagihan yang Dibebaskan ke Anggota Lain</button>' +
      '<p class="hint mt-8">Hanya jika Anda memilihnya: sisa target dibagi ulang (dibulatkan ke Rp500) kepada anggota yang belum lunas &amp; tidak dibebaskan. Tanpa bagi ulang, anggota lain membayar nominal semula.</p>' : "") +
    "</div>";

  // Tambah manual anggota yang bergabung setelah tagihan ini dibuat (mis. anggota ke-30 di tengah bulan).
  const existingIds = new Set(items.map(i => i.member_id));
  const candidates = activeMembers().filter(p => !existingIds.has(p.id));
  h += '<div class="card mt-12"><div class="eyebrow">Anggota Baru Bergabung</div>' +
    '<h3 style="font-size:16px;margin-top:4px">Tambah Anggota ke Tagihan Ini</h3>' +
    '<p class="hint mt-8">Pilih anggota asrama aktif yang belum ada di tagihan ' + esc(billTypeName(b.bill_type_id)) + " " + esc(periodLabel(b.period)) + '. Nominal bawaan mengikuti tarif tagihan ini dan dapat diubah, misalnya prorata bila bergabung di tengah bulan.</p>' +
    (candidates.length
      ? '<div class="flex gap-8 mt-12" style="align-items:flex-end;flex-wrap:wrap">' +
          '<div class="flex-1" style="min-width:170px"><label class="tiny muted" style="font-weight:800">ANGGOTA</label>' +
          '<select class="input" id="add-bill-member">' + candidates.map(p => '<option value="' + p.id + '">' + esc(p.full_name) + " (" + esc(p.username) + ")</option>").join("") + "</select></div>" +
          '<div style="min-width:150px"><label class="tiny muted" style="font-weight:800">NOMINAL (RP)</label>' +
          '<input class="input input-money" id="add-bill-amount" inputmode="numeric" value="' + moneyInputFormat(b.per_member_amount) + '"></div>' +
          '<button class="btn btn-primary btn-sm" style="min-height:50px" data-action="bill-add-member" data-id="' + b.id + '">＋ Tambahkan</button>' +
        "</div>"
      : '<p class="small muted mt-12">Semua anggota asrama aktif sudah ada di tagihan ini.</p>') +
    "</div>";

  h += '<div class="card mt-12">' + items.map(i => {
    const m = profileById(i.member_id);
    const canEdit = i.status !== "bebas" && i.status !== "lunas";
    return '<div class="item-row"><div class="flex" style="gap:10px;align-items:flex-start">' + avatarHtml(m, "sm") +
      '<div class="flex-1" style="min-width:0"><div class="row-title">' + esc(m ? m.full_name : "-") + "</div>" +
      '<div class="tiny muted">@' + esc(m ? m.username : "") + "</div>" +
      '<div class="mt-8 flex gap-8 wrap" style="align-items:center">' + billStatusBadge(i.status) +
        (i.verified_at && i.status === "lunas" ? '<span class="tiny muted">terverifikasi ' + fmtDateTime(i.verified_at) + "</span>" : "") +
      "</div>" +
      (i.status === "ditolak" && i.rejection_reason ? '<div class="alert red mt-8" style="padding:9px 12px"><span class="ic">⛔</span><div class="small"><b>Alasan:</b> ' + esc(i.rejection_reason) + "</div></div>" : "") +
      (i.proof_url ? '<div class="flex gap-8 wrap mt-8"><button class="btn btn-soft btn-xs" data-action="bill-proof-view" data-id="' + i.id + '">🖼️ ' + esc(i.proof_name || "Lihat Bukti") + '</button>' +
        '<button class="btn btn-danger btn-xs" data-action="bill-proof-delete" data-id="' + i.id + '">Hapus Bukti</button></div>' : "") +
      "</div>" +
      '<div class="right"><div class="amount-big">' + fmtRpSpace(i.amount) + "</div>" +
        (i.status === "bebas" ? '<div class="tiny muted">semula ' + fmtRpSpace(i.exempt_original_amount || 0) + "</div>" : "") +
      "</div></div>" +
      // ubah nominal
      (canEdit ? '<div class="flex gap-8 mt-8"><input class="input input-money" style="min-height:44px" id="amt-' + i.id + '" inputmode="numeric" value="' + moneyInputFormat(i.amount) + '" placeholder="Nominal (Rp)">' +
        '<button class="btn btn-ghost btn-sm" data-action="bill-item-amount" data-id="' + i.id + '">Ubah</button></div>' : "") +
      // aksi verifikasi / tunai / bebas
      '<div class="flex gap-8 wrap mt-8">' +
        (i.status === "menunggu" ? '<button class="btn btn-primary btn-sm flex-1" data-action="bill-item-approve" data-id="' + i.id + '">✓ Setujui</button><button class="btn btn-danger btn-sm" data-action="bill-item-reject" data-id="' + i.id + '">✕ Tolak</button>' : "") +
        ((i.status === "belum_bayar" || i.status === "ditolak") ? '<button class="btn btn-ghost btn-sm flex-1" data-action="bill-item-cash" data-id="' + i.id + '">💵 Tandai Lunas (Tunai)</button>' : "") +
        (i.status !== "bebas" && i.status !== "lunas" ? '<button class="btn btn-soft btn-sm" data-action="bill-item-exempt" data-id="' + i.id + '">Bebaskan</button>' : "") +
        (i.status === "bebas" ? '<button class="btn btn-ghost btn-sm" data-action="bill-item-unexempt" data-id="' + i.id + '">Batalkan Bebaskan</button>' : "") +
      "</div></div>";
  }).join("") + "</div>";

  // setor ke penyedia
  h += '<div class="section-head"><div><h2>Setoran ke Penyedia 🧾</h2><div class="sub">Pembayaran dari kas asrama untuk BULOG dan WIFI DLL</div></div>' +
    '<button class="btn btn-gold btn-sm" data-action="provider-open" data-id="' + b.id + '">＋ Catat Setoran</button></div>' +
    '<div class="card">' + (disetor.length ? disetor.map(p =>
      '<div class="row-item"><div class="icon-tile gold">🧾</div><div class="row-main"><div class="row-title">' + fmtRpSpace(p.amount) + '</div>' +
      '<div class="row-sub">' + fmtDate(p.payment_date) + (p.notes ? " • " + esc(p.notes) : "") + "</div></div>" +
      (p.receipt_url ? '<button class="btn btn-soft btn-xs" data-action="provider-receipt-view" data-id="' + p.id + '">Struk</button>' : "") +
      '<button class="btn btn-danger btn-xs" data-action="provider-delete" data-id="' + p.id + '">Hapus</button></div>').join("")
      : '<p class="muted small">Belum ada setoran ke penyedia untuk tagihan ini.</p>') + "</div>";

  h += '<div class="mt-12"><button class="btn btn-danger btn-block" data-action="bill-delete" data-id="' + b.id + '">Hapus Tagihan Ini (beserta rincian anggota)</button></div>';
  return h;
}
function renderMemberTagihan() {
  const my = (S.data.bill_items || []).filter(i => i.member_id === S.user.id).slice()
    .sort((a, b) => {
      const ba = billById(a.bill_id), bb = billById(b.bill_id);
      return String((bb || {}).due_date || "").localeCompare(String((ba || {}).due_date || ""));
    });
  const unpaid = my.filter(i => i.status === "belum_bayar" || i.status === "ditolak");
  const totalUnpaid = unpaid.reduce((s, i) => s + (Number(i.amount) || 0), 0);
  const arrears = unpaid.filter(i => itemIsOverdue(i));
  let h = "";
  if (arrears.length) {
    h += '<div class="card age-alert mt-12"><div style="font-weight:800;color:var(--red);font-size:15px">⚠️ Tunggakan Bulan Sebelumnya</div>' +
      arrears.map(i => {
        const b = billById(i.bill_id);
        return '<div class="kv"><span class="k">' + esc(billTypeName(b ? b.bill_type_id : "")) + " " + esc(b ? periodLabel(b.period) : "") + " (tempo " + esc(b ? fmtDate(b.due_date) : "-") + ')</span><span class="v" style="color:var(--red)">' + fmtRpSpace(i.amount) + "</span></div>";
      }).join("") +
      '<div class="kv"><span class="k"><b>Total tunggakan</b></span><span class="v" style="color:var(--red)">' + fmtRpSpace(arrears.reduce((s, i) => s + (Number(i.amount) || 0), 0)) + "</span></div></div>";
  }
  h += '<div class="hero-card mt-12" style="text-align:center"><div class="eyebrow" style="color:#D8C58C">Total Belum Lunas</div>' +
    '<div class="serif" style="font-size:34px;font-weight:700;color:#fff">' + fmtRpSpace(totalUnpaid) + "</div>" +
    '<div class="small" style="color:#BCD2C4">' + (unpaid.length ? unpaid.length + " tagihan menunggu pembayaran Anda" : "🎉 Semua tagihan Anda sudah lunas / dibebaskan") + "</div></div>";

  if (!my.length) h += emptyState("💳", "Belum ada tagihan", "Tagihan akan muncul setelah admin membuat tagihan bulan berjalan untuk anggota aktif.");
  else h += my.map(i => {
    const b = billById(i.bill_id);
    if (!b) return "";
    const over = itemIsOverdue(i);
    const canPay = i.status === "belum_bayar" || i.status === "ditolak";
    return '<div class="card bill-card ' + (over ? "overdue" : i.status === "lunas" ? "done" : "") + '">' +
      '<div class="flex" style="align-items:flex-start;gap:10px"><div class="flex-1">' +
        '<div style="font-weight:800;font-size:16px">' + esc(billTypeName(b.bill_type_id)) + ' <span class="muted" style="font-weight:600;font-size:12px">' + esc(periodLabel(b.period)) + "</span></div>" +
        '<div class="small muted">Jatuh tempo ' + fmtDate(b.due_date) + "</div></div>" + billStatusBadge(i.status) + "</div>" +
      '<div class="flex" style="align-items:center;justify-content:space-between;margin-top:8px;flex-wrap:wrap;gap:8px">' +
        '<span class="amount-big">' + fmtRpSpace(i.amount) + "</span>" +
        (i.paid_at && i.status === "lunas" ? '<span class="tiny muted">Lunas ' + fmtDate(i.paid_at) + "</span>" : "") + "</div>" +
      (i.status === "ditolak" && i.rejection_reason ? '<div class="alert red mt-8"><span class="ic">⛔</span><div class="small"><b>Bukti ditolak:</b> ' + esc(i.rejection_reason) + "<br>Silakan bayar ulang dan unggah bukti baru.</div></div>" : "") +
      (i.status === "bebas" ? '<div class="alert blue mt-8"><span class="ic">💙</span><div class="small">Tagihan ini <b>dibebaskan</b> oleh pengurus (mis. sedang tidak tinggal di asrama). Tidak perlu membayar.</div></div>' : "") +
      (i.proof_url ? '<div class="flex gap-8 wrap mt-8"><button class="btn btn-soft btn-xs" data-action="bill-proof-view" data-id="' + i.id + '">🖼️ ' + esc(i.proof_name || "Bukti Saya") + "</button></div>" : "") +
      (canPay ? '<button class="btn btn-gold btn-block mt-12" data-action="bill-pay-open" data-id="' + i.id + '">⬆️ Unggah Bukti Transfer</button>' +
        '<button class="btn btn-ghost btn-block mt-8" data-action="qris-pay" data-id="' + i.id + '">📱 Bayar pakai QRIS</button>' : "") +
      (i.status === "menunggu" ? '<div class="alert amber mt-8"><span class="ic">⏳</span><div class="small">Bukti Anda sedang menunggu verifikasi admin.</div></div>' : "") +
      "</div>";
  }).join("");
  return h;
}
async function renderRekapSection(admin) {
  const period = S.ui.recapPeriod;
  const recap = await getRecap(period);
  const bills = billsSorted(period);
  const providers = (S.data.provider_payments || []).filter(p => bills.some(b => b.id === p.bill_id));
  let h = '<div class="card mt-12">' + periodPickerHtml("recapPeriod", period) +
    (admin ? '<button class="btn btn-primary btn-block" data-action="export-png">⬇️ Ekspor Rekap PNG</button>' : "") +
    '<p class="hint mt-8">Rekap total bersifat <b>transparan</b> dan dapat dilihat seluruh anggota. Rincian per orang hanya terlihat oleh pemiliknya &amp; pengurus.</p></div>' +
    '<div class="mt-12">' + recapCardsHtml(recap, period) + "</div>";
  h += '<div class="section-head"><div><h2>Rincian per Jenis</h2><div class="sub">' + esc(periodLabel(period)) + "</div></div></div>";
  if (!bills.length) h += emptyState("📊", "Belum ada tagihan", "Tidak ada tagihan pada bulan yang dipilih.");
  else h += bills.map(b => {
    const items = (S.data.bill_items || []).filter(i => i.bill_id === b.id);
    // Untuk anggota di mode Supabase items hanya milik sendiri -> jangan tampilkan hitungan per orang yang menyesatkan
    const memberScoped = !admin && isSupabaseMode();
    const lunasItems = items.filter(i => i.status === "lunas");
    const terk = memberScoped ? null : lunasItems.reduce((s, i) => s + (Number(i.amount) || 0), 0);
    const disetor = (S.data.provider_payments || []).filter(p => p.bill_id === b.id).reduce((s, p) => s + (Number(p.amount) || 0), 0);
    return '<div class="card"><div class="flex" style="align-items:flex-start"><div class="flex-1"><b style="font-size:15.5px">' + esc(billTypeName(b.bill_type_id)) + '</b>' +
      '<div class="small muted">Tempo ' + fmtDate(b.due_date) + "</div></div>" +
      '<span class="badge b-gray no-dot">' + fmtRpSpace(b.total_amount) + " total</span></div>" +
      '<div class="kv"><span class="k">Per anggota (setelah pembulatan)</span><span class="v">' + fmtRpSpace(b.per_member_amount) + "</span></div>" +
      (memberScoped ? "" : '<div class="kv"><span class="k">Terkumpul dari anggota</span><span class="v" style="color:var(--green)">' + fmtRpSpace(terk) + " (" + lunasItems.length + "/" + items.length + " lunas)</span></div>") +
      '<div class="kv"><span class="k">Sudah disetor ke penyedia</span><span class="v">' + fmtRpSpace(disetor) + '</span></div>' +
      '<div class="kv"><span class="k">Saldo kas / selisih</span><span class="v" style="color:var(--gold)">' + fmtRpSpace(b.rounding_surplus) + "</span></div></div>";
  }).join("");
  if (providers.length) {
    h += '<div class="section-head"><div><h2>Riwayat Setor ke Penyedia</h2></div></div><div class="card">' +
      providers.map(p => {
        const b = billById(p.bill_id);
        return '<div class="row-item"><div class="icon-tile gold">🧾</div><div class="row-main"><div class="row-title">' + fmtRpSpace(p.amount) + '</div>' +
          '<div class="row-sub">' + esc(billTypeName(b ? b.bill_type_id : "")) + " • " + fmtDate(p.payment_date) + (p.notes ? " • " + esc(p.notes) : "") + "</div></div>" +
          (p.receipt_url ? '<button class="btn btn-soft btn-xs" data-action="provider-receipt-view" data-id="' + p.id + '">Struk</button>' : "") + "</div>";
      }).join("") + "</div>";
  }
  return h;
}

/* ---------- Formulir pembayaran (modal) ---------- */
function openCreateBillForm() {
  const types = (S.data.bill_types || []).filter(t => t.is_active !== false);
  const existing = billsForPeriod(S.ui.billPeriod).map(b => b.bill_type_id);
  openModal(
    sheetHead("Buat Tagihan Bulanan", "Tarif per anggota diratakan ke semua anggota asrama aktif — total dari penyedia boleh dikosongkan") +
    '<form data-form="bill-create">' +
      '<div class="field"><label>Jenis Tagihan</label><select class="input" name="bill_type_id" required data-change="bill-create-preview">' +
        '<option value="">-- Pilih jenis --</option>' +
        types.map(t => '<option value="' + t.id + '"' + (existing.includes(t.id) ? " disabled" : "") + ">" + esc(t.name) + " — " + esc(t.group_name || "") + (existing.includes(t.id) ? " (sudah ada bulan ini)" : "") + "</option>").join("") +
      "</select></div>" +
      '<div class="field"><label>Periode Bulan</label><input class="input" type="month" name="period" required value="' + esc(S.ui.billPeriod) + '" data-change="bill-create-preview"></div>' +
      '<div class="field"><label>Tarif per Anggota (Rp) — wajib</label><input class="input input-money" name="tariff_amount" required inputmode="numeric" placeholder="cth. 40.000" data-change="bill-create-preview"><p class="hint">Nominal inilah yang langsung dicatat sebagai tagihan individu setiap anggota, misalnya WIFI DLL Rp40.000 berarti setiap anggota membayar Rp40.000.</p></div>' +
      '<div class="field"><label>Total Tagihan dari Penyedia (Rp) — opsional</label><input class="input input-money" name="total_amount" inputmode="numeric" placeholder="Boleh dikosongkan" data-change="bill-create-preview"><p class="hint">Isi hanya bila ingin mencocokkan dengan tagihan resmi penyedia; selisihnya dicatat sebagai saldo kas.</p></div>' +
      '<div class="field"><label>Tanggal Jatuh Tempo</label><input class="input" type="date" name="due_date" required value="' + todayISO() + '"></div>' +
      '<div class="field"><label>Catatan</label><input class="input" name="notes" placeholder="Opsional"></div>' +
      '<div id="bill-create-preview" class="alert blue mb-12"><span class="ic">🧮</span><div class="small">Perhitungan per anggota akan tampil di sini.</div></div>' +
      '<button class="btn btn-primary btn-block" type="submit">Buat Tagihan untuk Semua Anggota</button></form>'
  );
  updateBillCreatePreview();
}
function updateBillCreatePreview() {
  const form = document.querySelector('form[data-form="bill-create"]');
  const box = document.getElementById("bill-create-preview");
  if (!form || !box) return;
  // Segarkan opsi jenis: jenis yang sudah ada pada periode terpilih dinonaktifkan.
  if (form.bill_type_id && form.period) {
    const taken = new Set(billsForPeriod(form.period.value).map(b => b.bill_type_id));
    Array.from(form.bill_type_id.options).forEach(o => {
      if (o.value) o.disabled = taken.has(o.value);
    });
    if (form.bill_type_id.value && taken.has(form.bill_type_id.value)) form.bill_type_id.value = "";
  }
  const tariff = form.tariff_amount ? parseMoney(form.tariff_amount.value) : 0;
  const total = parseMoney(form.total_amount.value);
  const n = activeMembers().length;
  if (!tariff || !n) {
    box.innerHTML = '<span class="ic">🧮</span><div class="small">Isi <b>tarif per anggota</b> (wajib). Saat ini ada <b>' + n + "</b> anggota asrama aktif — termasuk Ketua/Admin yang berstatus anggota.</div>";
    return;
  }
  const collected = tariff * n;
  if (total > 0) {
    const kas = collected - total;
    box.innerHTML = '<span class="ic">🧮</span><div class="small">Setiap anggota membayar <b>' + fmtRpSpace(tariff) + "</b> untuk jenis ini (" + n + " anggota)." +
      " Terkumpul bila semua bayar: <b>" + fmtRpSpace(collected) + "</b>. Total provider " + fmtRpSpace(total) +
      " → selisih <b>" + fmtRpSpace(kas) + "</b> dicatat sebagai <b>saldo kas</b> (negatif berarti kekurangan).</div>";
  } else {
    box.innerHTML = '<span class="ic">🧮</span><div class="small">Setiap anggota membayar <b>' + fmtRpSpace(tariff) + "</b> untuk jenis ini (" + n + " anggota)." +
      " Total provider tidak diisi → total tagihan dicatat <b>" + fmtRpSpace(collected) + "</b> (tarif × anggota), selisih kas <b>Rp0</b>.</div>";
  }
}
/* ---------- QRIS statis per jenis (BULOG & WIFI DLL) ---------- */
function qrisSettingFor(billTypeId) {
  return (S.data.qris_settings || []).find(q => q.bill_type_id === billTypeId) || null;
}
function renderQrisAdminCards() {
  const types = (S.data.bill_types || []).filter(t => t.is_active !== false);
  let h = '<div class="section-head"><div><h2>QRIS Asrama 📱</h2><div class="sub">Satu QRIS untuk tiap jenis tagihan — anggota mengunduh dan memindainya untuk membayar</div></div></div>';
  h += '<div class="stat-grid" style="margin-top:0">' + types.map(t => {
    const s = qrisSettingFor(t.id);
    const isBulog = t.name === "BULOG";
    return '<div class="card" style="margin-top:0"><div class="flex" style="gap:10px;align-items:flex-start">' +
      '<div class="icon-tile ' + (isBulog ? "gold" : "") + '">' + (isBulog ? "🌾" : "📶") + "</div>" +
      '<div class="flex-1" style="min-width:0"><div style="font-weight:800;font-size:15.5px">QRIS ' + esc(t.name) + "</div>" +
      '<div class="small muted">' + (s ? esc(s.merchant_name || "Merchant QRIS") + " • terpasang" : "Belum diatur pengurus") + "</div></div>" +
      (s ? '<span class="badge b-green">Aktif</span>' : '<span class="badge b-amber">Kosong</span>') +
      "</div>" +
      '<div class="flex gap-8 wrap mt-12">' +
        '<button class="btn btn-primary btn-sm flex-1" data-action="qris-manage" data-type="' + t.id + '">' + (s ? "Ganti QR" : "Unggah QR") + "</button>" +
        (s ? '<button class="btn btn-ghost btn-sm" data-action="qris-view-setting" data-type="' + t.id + '">Lihat</button>' +
             '<button class="btn btn-danger btn-sm" data-action="qris-delete-setting" data-type="' + t.id + '">Hapus</button>' : "") +
      "</div></div>";
  }).join("") + "</div>";
  return h;
}
function openQrisForm(billTypeId) {
  const t = billTypeById(billTypeId);
  const existing = qrisSettingFor(billTypeId);
  openModal(
    sheetHead("QRIS " + (t ? t.name : ""), "Unggah gambar QRIS merchant asrama untuk jenis tagihan ini") +
    '<form data-form="qris-save"><input type="hidden" name="bill_type_id" value="' + billTypeId + '">' +
      '<div class="field"><label>Nama Merchant (tampil ke anggota)</label><input class="input" name="merchant_name" value="' + esc(existing ? (existing.merchant_name || "") : "") + '" placeholder="cth. AL-MUFIDAH BULOG"></div>' +
      '<div class="field"><label>Gambar QRIS (JPG/PNG)</label>' +
        '<label class="file-drop"><span class="ic">📱</span><span id="qris-file-name">' + (existing ? "Ketuk untuk mengganti gambar" : "Ketuk untuk memilih gambar QRIS") + '</span>' +
        '<input type="file" name="qris_image" accept=".jpg,.jpeg,.png" class="hidden" data-change="qris-file"></label>' +
        '<p class="hint">Gunakan QRIS merchant dari bank/e-wallet asrama. Anggota akan mengunduh dan memindai gambar ini lalu memasukkan nominal tagihannya.</p></div>' +
      '<button class="btn btn-primary btn-block" type="submit">Simpan QRIS</button></form>'
  );
}
async function openQrisPayModal(item) {
  const b = billById(item.bill_id);
  if (!b) return;
  const typeName = billTypeName(b.bill_type_id);
  const setting = qrisSettingFor(b.bill_type_id);
  if (!setting) {
    openModal(sheetHead("Bayar pakai QRIS — " + typeName, periodLabel(b.period)) +
      '<div class="alert amber"><span class="ic">📱</span><div class="small">QRIS untuk jenis ini <b>belum diatur pengurus</b>. Silakan lakukan transfer manual, lalu unggah bukti transfer seperti biasa.</div></div>' +
      '<button class="btn btn-ghost btn-block mt-12" data-action="close-modal">Tutup</button>');
    return;
  }
  window.__qrisPayItemId = item.id;
  window.__qrisPayUrl = "";
  openModal(
    sheetHead("Bayar pakai QRIS — " + typeName, (setting.merchant_name || "Merchant QRIS") + " • " + periodLabel(b.period) + " • Tempo " + fmtDate(b.due_date)) +
    '<div id="qris-pay-img" class="center"><div class="spinner" style="margin:24px auto"></div><p class="small muted">Memuat QRIS…</p></div>' +
    '<div class="kas-box mt-12" style="text-align:center"><div class="label">Nominal yang wajib dibayar</div><div class="amount">' + fmtRpSpace(item.amount) + "</div></div>" +
    '<div class="small muted mt-12" style="line-height:1.7">1) Pindai QR dengan e-wallet/m-banking apa saja, atau unduh gambarnya lalu pindai dari galeri.<br>2) Masukkan nominal <b>persis</b> seperti di atas.<br>3) Selesaikan pembayaran.<br>4) Kembali ke tagihan ini dan tekan <b>Unggah Bukti Transfer</b>.</div>' +
    '<button class="btn btn-gold btn-block mt-12" data-action="qris-download" data-id="' + item.id + '">⬇️ Unduh QRIS (PNG)</button>' +
    '<button class="btn btn-primary btn-block mt-8" data-action="bill-pay-open" data-id="' + item.id + '">⬆️ Sudah Bayar? Unggah Bukti</button>' +
    '<button class="btn btn-ghost btn-block mt-8" data-action="close-modal">Tutup</button>'
  );
  try {
    const url = await getSignedUrl(setting.image_path, "qris-images");
    window.__qrisPayUrl = url;
    const box = document.getElementById("qris-pay-img");
    if (box) box.innerHTML = '<div class="photo-view" style="max-width:340px;margin:0 auto"><img src="' + esc(url) + '" alt="QRIS ' + esc(typeName) + '"></div>';
  } catch (e) {
    const box = document.getElementById("qris-pay-img");
    if (box) box.innerHTML = '<div class="alert red"><span class="ic">⚠️</span><div class="small">' + esc(e.message) + "</div></div>";
  }
}
function loadImageCross(src) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    if (!String(src).startsWith("data:")) img.crossOrigin = "anonymous";
    img.onload = () => resolve(img);
    img.onerror = reject;
    img.src = src;
  });
}
async function downloadQrisPoster(item) {
  const b = billById(item.bill_id);
  if (!b) return;
  const setting = qrisSettingFor(b.bill_type_id);
  if (!setting) { toast("QRIS jenis ini belum diatur pengurus.", true); return; }
  const typeName = billTypeName(b.bill_type_id);
  const url = (window.__qrisPayItemId === item.id && window.__qrisPayUrl)
    ? window.__qrisPayUrl
    : await getSignedUrl(setting.image_path, "qris-images");
  const qrImg = await loadImageCross(url);
  const W = 1080, H = 1440;
  const canvas = document.createElement("canvas");
  canvas.width = W; canvas.height = H;
  const ctx = canvas.getContext("2d");
  function rr(x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  }
  function txt(str, x, y, font, color, align) {
    ctx.font = font; ctx.fillStyle = color; ctx.textAlign = align || "left";
    ctx.fillText(str, x, y); ctx.textAlign = "left";
  }
  ctx.fillStyle = "#F6F1E7"; ctx.fillRect(0, 0, W, H);
  const hg = ctx.createLinearGradient(0, 0, W, 250);
  hg.addColorStop(0, "#0C1F19"); hg.addColorStop(1, "#17463A");
  ctx.fillStyle = hg; ctx.fillRect(0, 0, W, 250);
  ctx.fillStyle = "#C6A15B"; ctx.fillRect(0, 244, W, 6);
  txt("AL-MUFIDAH", W / 2, 108, "700 58px Fraunces, Georgia, serif", "#FFFFFF", "center");
  txt("BAYAR TAGIHAN PAKAI QRIS — " + typeName.toUpperCase(), W / 2, 162, "800 30px 'Plus Jakarta Sans', sans-serif", "#EFE3BC", "center");
  txt(setting.merchant_name || "Merchant QRIS Asrama", W / 2, 206, "400 26px 'Plus Jakarta Sans', sans-serif", "#B9CFC2", "center");
  /* Kartu QR */
  const qrSize = 700, qrX = (W - qrSize) / 2, qrY = 292;
  rr(qrX - 28, qrY - 28, qrSize + 56, qrSize + 56, 32); ctx.fillStyle = "#FFFFFF"; ctx.fill();
  ctx.strokeStyle = "#C6A15B"; ctx.lineWidth = 4; ctx.stroke();
  ctx.drawImage(qrImg, qrX, qrY, qrSize, qrSize);
  let y = qrY + qrSize + 96;
  txt("NOMINAL WAJIB DIBAYAR", W / 2, y, "800 24px 'Plus Jakarta Sans', sans-serif", "#6B7A72", "center");
  txt(fmtRpSpace(item.amount), W / 2, y + 62, "800 64px 'Plus Jakarta Sans', sans-serif", "#122A23", "center");
  y += 122;
  txt(typeName + " " + periodLabel(b.period) + " • Jatuh tempo " + fmtDate(b.due_date), W / 2, y, "600 27px 'Plus Jakarta Sans', sans-serif", "#17463A", "center");
  y += 52;
  txt("Pindai dengan e-wallet / m-banking apa saja,", W / 2, y, "400 26px 'Plus Jakarta Sans', sans-serif", "#6B7A72", "center");
  txt("masukkan nominal persis di atas, lalu unggah bukti bayar di aplikasi.", W / 2, y + 38, "400 26px 'Plus Jakarta Sans', sans-serif", "#6B7A72", "center");
  /* Footer */
  ctx.fillStyle = "#122A23"; ctx.fillRect(0, H - 96, W, 96);
  ctx.fillStyle = "#C6A15B"; ctx.fillRect(0, H - 96, W, 5);
  txt("AL-MUFIDAH — Monitoring Asrama", W / 2, H - 44, "700 26px Fraunces, Georgia, serif", "#EFE3BC", "center");
  const blob = await new Promise(res => canvas.toBlob(res, "image/png"));
  if (!blob) throw new Error("Gagal membuat gambar QRIS.");
  const slug = typeName.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = "qris-" + slug + "-" + b.period + ".png";
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 1200);
  toast("QRIS berhasil diunduh.");
  return blob;
}
function openPayForm(item) {
  const b = billById(item.bill_id);
  openModal(
    sheetHead("Unggah Bukti Transfer", billTypeName(b ? b.bill_type_id : "") + " " + (b ? periodLabel(b.period) : "") + " • " + fmtRpSpace(item.amount)) +
    '<form data-form="bill-pay"><input type="hidden" name="item_id" value="' + item.id + '">' +
      '<div class="alert blue mb-12"><span class="ic">ℹ️</span><div class="small">Transfer tepat <b>' + fmtRpSpace(item.amount) + '</b> ke rekening pengurus, lalu unggah buktinya (JPG/PNG/PDF, maks. 2 MB). Status menjadi <b>Menunggu Verifikasi</b>.</div></div>' +
      '<div class="field"><label>Bukti Transfer</label>' +
        '<label class="file-drop"><span class="ic">🧾</span><span id="pay-file-name">Ketuk untuk memilih berkas</span>' +
        '<input type="file" name="proof" accept=".jpg,.jpeg,.png,.pdf" class="hidden" data-change="pay-file"></label>' +
        '<p class="hint">Bukti tersimpan privat — hanya dapat dilihat oleh Anda sendiri &amp; pengurus. Admin dapat menghapus bukti agar hemat penyimpanan.</p></div>' +
      '<button class="btn btn-gold btn-block" type="submit">Kirim Bukti Pembayaran</button></form>'
  );
}
function openRejectForm(item) {
  openModal(
    sheetHead("Tolak Bukti Pembayaran", "Alasan akan terlihat oleh anggota ybs") +
    '<form data-form="bill-reject"><input type="hidden" name="item_id" value="' + item.id + '">' +
      '<div class="field"><label>Alasan Penolakan</label><textarea class="input" name="reason" required placeholder="cth. Nominal tidak sesuai / bukti buram, mohon unggah ulang"></textarea></div>' +
      '<button class="btn btn-danger btn-block" type="submit">Tolak Pembayaran</button></form>'
  );
}
function openProviderForm(bill) {
  openModal(
    sheetHead("Catat Setoran ke Penyedia", billTypeName(bill.bill_type_id) + " • " + periodLabel(bill.period)) +
    '<form data-form="provider-save"><input type="hidden" name="bill_id" value="' + bill.id + '">' +
      '<div class="field"><label>Tanggal Setor</label><input class="input" type="date" name="payment_date" required value="' + todayISO() + '"></div>' +
      '<div class="field"><label>Nominal Disetor (Rp)</label><input class="input input-money" name="amount" required inputmode="numeric" placeholder="cth. 350.000"></div>' +
      '<div class="field"><label>Foto Struk / Bukti Setor</label>' +
        '<label class="file-drop"><span class="ic">🧾</span><span id="provider-file-name">Ketuk untuk memilih (JPG/PNG/PDF, maks. 2 MB)</span>' +
        '<input type="file" name="receipt" accept=".jpg,.jpeg,.png,.pdf" class="hidden" data-change="provider-file"></label></div>' +
      '<div class="field"><label>Catatan</label><input class="input" name="notes" placeholder="cth. Transfer ke penyedia"></div>' +
      '<button class="btn btn-primary btn-block" type="submit">Simpan Setoran</button></form>'
  );
}

/* ---------- Logika tagihan ---------- */
async function createBill(data) {
  // data: bill_type_id, period, tariff_amount (WAJIB, per anggota), total_amount (opsional), due_date, notes
  if (billsForPeriod(data.period).some(b => b.bill_type_id === data.bill_type_id)) {
    throw new Error("Jenis tagihan ini sudah dibuat untuk periode tersebut (satu jenis hanya sekali per bulan).");
  }
  const members = activeMembers();
  if (!members.length) throw new Error("Tidak ada anggota asrama aktif untuk diberi tagihan.");
  const per = Number(data.tariff_amount) || 0;
  if (per <= 0) throw new Error("Tarif per anggota wajib diisi dan harus lebih dari Rp0.");
  const providerTotal = Number(data.total_amount) || 0;
  const total = providerTotal > 0 ? providerTotal : per * members.length;
  const bill = await dbInsert("bills", {
    bill_type_id: data.bill_type_id, period: data.period, total_amount: total,
    due_date: data.due_date, per_member_amount: per, member_count: members.length,
    rounding_surplus: per * members.length - total,
    notes: data.notes || "", created_by: S.user.id, created_at: nowISO()
  });
  for (const m of members) {
    await dbInsert("bill_items", {
      bill_id: bill.id, member_id: m.id, amount: per, status: "belum_bayar",
      is_exempt: false, exempt_original_amount: 0, proof_url: null, proof_name: null,
      rejection_reason: "", paid_at: null, verified_at: null, verified_by: null
    });
  }
  S.ui.billPeriod = data.period;
  S.ui.billDetailId = bill.id;
  return bill;
}
async function redistributeBill(billId) {
  const b = billById(billId);
  const items = itemsForBill(billId);
  const settled = items.filter(i => i.status === "lunas" || i.status === "menunggu")
    .reduce((s, i) => s + (Number(i.amount) || 0), 0);
  const targets = items.filter(i => i.status === "belum_bayar" || i.status === "ditolak");
  if (!targets.length) { toast("Tidak ada anggota belum lunas yang dapat dibagi ulang.", true); return; }
  const remaining = Math.max(0, (Number(b.total_amount) || 0) - settled);
  const newPer = ceilTo500(remaining / targets.length);
  const oldSum = targets.reduce((s, i) => s + (Number(i.amount) || 0), 0);
  const newSum = newPer * targets.length;
  const deltaKas = newSum - oldSum;
  confirmAction("🔄 Bagi Ulang Tagihan yang Dibebaskan?",
    "Sisa target " + fmtRpSpace(remaining) + " akan dibagi ke " + targets.length + " anggota belum lunas:\n" +
    "• Nominal baru per orang: " + fmtRpSpace(newPer) + "\n" +
    "• Selisih pembulatan baru: " + fmtRpSpace(deltaKas) + " menyesuaikan saldo kas\n" +
    "• Anggota yang sudah lunas/menunggu tetap pada nominal semula.\n\nLanjutkan pembagian ulang?",
    "Ya, Bagi Ulang",
    async () => {
      try {
        for (const i of targets) await dbUpdate("bill_items", i.id, { amount: newPer });
        await dbUpdate("bills", b.id, { rounding_surplus: (Number(b.rounding_surplus) || 0) + deltaKas, per_member_amount: newPer });
        toast("Tagihan berhasil dibagi ulang. Nominal baru " + fmtRpSpace(newPer) + " per anggota belum lunas.");
        renderPage();
      } catch (e) { toast("Gagal membagi ulang: " + e.message, true); }
    });
}
/* Ekspor rekap bulanan sebagai poster PNG (A4 vertikal, tema AL-MUFIDAH).
   Keterangan sama lengkapnya dengan ekspor lama: ringkasan, per jenis,
   rincian per anggota, setoran penyedia, dan papan peringatan top-5 poin. */
async function exportRecapPng(period) {
  const bills = billsSorted(period);
  const recap = computeRecap(period);
  const allItems = [];
  bills.forEach(b => itemsForBill(b.id).forEach(i => allItems.push({ bill: b, item: i })));
  allItems.sort((a, b) =>
    profileName(a.item.member_id).localeCompare(profileName(b.item.member_id)) ||
    billTypeName(a.bill.bill_type_id).localeCompare(billTypeName(b.bill.bill_type_id)));
  const providers = (S.data.provider_payments || []).filter(p => bills.some(b => b.id === p.bill_id))
    .slice().sort((a, b) => String(a.payment_date).localeCompare(String(b.payment_date)));
  const top5 = (typeof top5ByPoints === "function") ? top5ByPoints() : [];

  const W = 1240, M = 64, CW = W - M * 2;
  const est = 330
    + 84 + (158 * 2 + 24) + 52
    + 84 + (bills.length ? bills.length * 128 + (bills.length - 1) * 16 + 48 : 96)
    + 84 + (52 + Math.max(1, allItems.length) * 52 + 30)
    + 84 + (providers.length ? providers.length * 56 + 44 : 90)
    + 84 + (78 + Math.max(1, top5.length) * 56 + 30)
    + 190;
  const H = Math.max(1754, Math.ceil(est));

  const canvas = document.createElement("canvas");
  canvas.width = W; canvas.height = H;
  const ctx = canvas.getContext("2d");

  const PINE = "#17463A", PINE2 = "#1B5E4B", INK = "#122A23", GOLD = "#C6A15B", GOLD_D = "#9A6B12";
  const MUTED = "#6B7A72", RED = "#B42318", GREEN = "#137547", AMBER = "#9A6B12", CREAM = "#F6F1E7";

  function rr(x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  }
  function roundFill(x, y, w, h, r, fill) { rr(x, y, w, h, r); ctx.fillStyle = fill; ctx.fill(); }
  function txt(str, x, y, font, color, align) {
    ctx.font = font; ctx.fillStyle = color; ctx.textAlign = align || "left";
    ctx.fillText(str, x, y); ctx.textAlign = "left";
  }
  function ellipsize(str, maxW) {
    let s = String(str == null ? "" : str);
    while (s.length && ctx.measureText(s).width > maxW) s = s.slice(0, -1);
    return s.length < String(str).length ? s.trimEnd() + "…" : s;
  }
  function fitFont(str, baseSize, weight, family, maxW) {
    let size = baseSize;
    ctx.font = weight + " " + size + "px " + family;
    while (size > 20 && ctx.measureText(str).width > maxW) {
      size -= 2; ctx.font = weight + " " + size + "px " + family;
    }
    return size;
  }
  function sectionHead(eyebrow, title, y) {
    txt(eyebrow.toUpperCase(), M, y, "800 20px 'Plus Jakarta Sans', sans-serif", GOLD_D);
    txt(title, M, y + 42, "800 36px 'Plus Jakarta Sans', sans-serif", INK);
    return y + 78;
  }
  function cardShadow(x, y, w, h) {
    roundFill(x, y + 8, w, h, 20, "rgba(18,42,35,0.08)");
    roundFill(x, y, w, h, 20, "#FFFFFF");
  }

  /* Latar krem */
  ctx.fillStyle = CREAM; ctx.fillRect(0, 0, W, H);

  /* Header pinus */
  const hg = ctx.createLinearGradient(0, 0, W, 320);
  hg.addColorStop(0, "#0C1F19"); hg.addColorStop(1, PINE);
  ctx.fillStyle = hg; ctx.fillRect(0, 0, W, 320);
  ctx.fillStyle = GOLD; ctx.fillRect(0, 314, W, 6);
  ctx.fillStyle = "rgba(233,217,174,0.14)";
  [[1080, 40, 150], [1140, 170, 90], [980, 250, 60]].forEach(c => {
    ctx.beginPath(); ctx.arc(c[0], c[1], c[2], 0, Math.PI * 2); ctx.fill();
  });
  rr(M, 58, 128, 128, 28); ctx.fillStyle = "#22392F"; ctx.fill();
  ctx.strokeStyle = GOLD; ctx.lineWidth = 4; ctx.stroke();
  txt("AM", M + 64, 140, "700 54px Fraunces, Georgia, serif", "#E9D9AE", "center");
  txt("AL-MUFIDAH", M + 164, 138, "700 64px Fraunces, Georgia, serif", "#FFFFFF");
  try { ctx.letterSpacing = "6px"; } catch (e) {}
  txt("MONITORING ASRAMA", M + 166, 190, "700 25px 'Plus Jakarta Sans', sans-serif", "#B9CFC2");
  try { ctx.letterSpacing = "0px"; } catch (e) {}
  txt("Rekap Pembayaran Bulanan", M + 166, 238, "400 27px 'Plus Jakarta Sans', sans-serif", "#CFE0D4");
  /* Pil periode */
  const pw = 380;
  roundFill(W - M - pw, 72, pw, 68, 34, GOLD);
  txt(periodLabel(period), W - M - pw / 2, 118, "800 32px 'Plus Jakarta Sans', sans-serif", "#231804", "center");
  txt("SALDO KAS (PEMBULATAN)", W - M, 196, "800 20px 'Plus Jakarta Sans', sans-serif", "#B9CFC2", "right");
  txt(fmtRpSpace(recap.saldoKas), W - M, 244, "700 44px Fraunces, Georgia, serif", "#EFE3BC", "right");

  let y = 320 + 58;

  /* Ringkasan */
  y = sectionHead("Ringkasan", "Total Bulan Ini", y);
  const summaries = [
    { label: "TOTAL TAGIHAN", value: recap.totalTagihan, color: PINE },
    { label: "TERKUMPUL (LUNAS)", value: recap.terkumpul, color: GREEN },
    { label: "BELUM DIBAYAR", value: recap.belum, color: RED },
    { label: "MENUNGGU VERIFIKASI", value: recap.menunggu, color: AMBER },
    { label: "SUDAH DISETOR", value: recap.disetor, color: PINE2 },
    { label: "DIBEBASKAN", value: recap.dibebaskan, color: "#6D4BA6" }
  ];
  const cardW = (CW - 48) / 3, cardH = 158;
  summaries.forEach((s, idx) => {
    const cx = M + (idx % 3) * (cardW + 24);
    const cy = y + Math.floor(idx / 3) * (cardH + 24);
    cardShadow(cx, cy, cardW, cardH);
    roundFill(cx, cy + 20, 10, cardH - 40, 5, s.color);
    txt(s.label, cx + 30, cy + 56, "800 19px 'Plus Jakarta Sans', sans-serif", MUTED);
    const fs = fitFont(fmtRpSpace(s.value), 40, "800", "'Plus Jakarta Sans', sans-serif", cardW - 56);
    txt(fmtRpSpace(s.value), cx + 30, cy + 118, "800 " + fs + "px 'Plus Jakarta Sans', sans-serif", s.color === PINE || s.color === PINE2 ? INK : s.color);
  });
  y += cardH * 2 + 24 + 30;
  txt(bills.length + " jenis tagihan (BULOG & WIFI DLL) • Ringkasan pembayaran anggota asrama", M, y, "400 22px 'Plus Jakarta Sans', sans-serif", MUTED);
  y += 58;

  /* Per jenis tagihan */
  y = sectionHead("Per Jenis Tagihan", "BULOG & WIFI DLL", y);
  if (!bills.length) {
    txt("Belum ada tagihan pada periode ini.", M, y + 30, "400 25px 'Plus Jakarta Sans', sans-serif", MUTED);
    y += 84;
  }
  bills.forEach(b => {
    const items = itemsForBill(b.id);
    const terk = items.filter(i => i.status === "lunas").reduce((s, i) => s + (Number(i.amount) || 0), 0);
    const setor = providers.filter(p => p.bill_id === b.id).reduce((s, p) => s + (Number(p.amount) || 0), 0);
    cardShadow(M, y, CW, 128);
    const isBulog = billTypeName(b.bill_type_id) === "BULOG";
    ctx.beginPath(); ctx.arc(M + 62, y + 64, 34, 0, Math.PI * 2);
    ctx.fillStyle = isBulog ? GOLD : PINE; ctx.fill();
    txt(isBulog ? "B" : "W", M + 62, y + 77, "800 34px 'Plus Jakarta Sans', sans-serif", isBulog ? "#231804" : "#EFE6CC", "center");
    txt(billTypeName(b.bill_type_id), M + 118, y + 48, "800 33px 'Plus Jakarta Sans', sans-serif", INK);
    txt("Tempo " + fmtDate(b.due_date) + " • " + fmtRpSpace(b.per_member_amount) + " × " + b.member_count + " anggota", M + 118, y + 82, "400 21px 'Plus Jakarta Sans', sans-serif", MUTED);
    txt(fmtRpSpace(b.total_amount), W - M - 28, y + 50, "800 34px 'Plus Jakarta Sans', sans-serif", INK, "right");
    txt("Terkumpul " + fmtRpSpace(terk), W - M - 28, y + 82, "700 21px 'Plus Jakarta Sans', sans-serif", GREEN, "right");
    txt("Sudah disetor " + fmtRpSpace(setor) + " • Saldo kas " + fmtRpSpace(b.rounding_surplus), M + 118, y + 112, "400 20px 'Plus Jakarta Sans', sans-serif", MUTED);
    y += 128 + 16;
  });
  y += 36;

  /* Rincian per anggota */
  y = sectionHead("Rincian per Anggota", "Status Pembayaran", y);
  const tableTop = y;
  const rowH = 52;
  cardShadow(M, tableTop, CW, 52 + Math.max(1, allItems.length) * rowH + 22);
  roundFill(M, tableTop, CW, 52, 18, PINE);
  ctx.fillStyle = PINE; ctx.fillRect(M, tableTop + 30, CW, 22);
  txt("ANGGOTA", M + 28, tableTop + 35, "800 20px 'Plus Jakarta Sans', sans-serif", "#EFE6CC");
  txt("JENIS", M + 500, tableTop + 35, "800 20px 'Plus Jakarta Sans', sans-serif", "#EFE6CC");
  txt("NOMINAL", W - M - 284, tableTop + 35, "800 20px 'Plus Jakarta Sans', sans-serif", "#EFE6CC", "right");
  txt("STATUS", W - M - 28, tableTop + 35, "800 20px 'Plus Jakarta Sans', sans-serif", "#EFE6CC", "right");
  const statusColors = {
    lunas: ["#E3F3E9", GREEN], menunggu: ["#FBF0D7", AMBER],
    belum_bayar: ["#FDECEA", RED], ditolak: ["#FDECEA", RED], bebas: ["#F0EAF9", "#6D4BA6"]
  };
  if (!allItems.length) {
    txt("Belum ada rincian anggota pada periode ini.", M + 28, tableTop + 52 + 38, "400 24px 'Plus Jakarta Sans', sans-serif", MUTED);
  }
  allItems.forEach((row, idx) => {
    const ry = tableTop + 52 + idx * rowH;
    if (idx % 2 === 1) { ctx.fillStyle = "#F8F4EA"; ctx.fillRect(M + 2, ry, CW - 4, rowH); }
    ctx.strokeStyle = "#EAEFF0"; ctx.lineWidth = 1;
    ctx.beginPath(); ctx.moveTo(M + 24, ry + rowH); ctx.lineTo(W - M - 24, ry + rowH); ctx.stroke();
    const memb = profileById(row.item.member_id);
    txt(ellipsize(memb ? memb.full_name : "-", 420), M + 28, ry + 35, "700 24px 'Plus Jakarta Sans', sans-serif", INK);
    txt(ellipsize(billTypeName(row.bill.bill_type_id), 180), M + 500, ry + 35, "600 23px 'Plus Jakarta Sans', sans-serif", MUTED);
    txt(fmtRp(row.item.amount), W - M - 284, ry + 35, "800 24px 'Plus Jakarta Sans', sans-serif", INK, "right");
    const st = STATUS_BILL[row.item.status] || { label: row.item.status };
    const sc = statusColors[row.item.status] || ["#EEF0EE", MUTED];
    ctx.font = "800 18px 'Plus Jakarta Sans', sans-serif";
    const pillW = ctx.measureText(st.label).width + 32;
    roundFill(W - M - 28 - pillW, ry + 10, pillW, 32, 16, sc[0]);
    txt(st.label, W - M - 28 - pillW / 2, ry + 33, "800 18px 'Plus Jakarta Sans', sans-serif", sc[1], "center");
  });
  y = tableTop + 52 + Math.max(1, allItems.length) * rowH + 22 + 44;

  /* Setoran ke penyedia */
  y = sectionHead("Setoran ke Penyedia", "Pembayaran dari Kas Asrama", y);
  if (!providers.length) {
    txt("Belum ada setoran ke penyedia pada periode ini.", M, y + 28, "400 24px 'Plus Jakarta Sans', sans-serif", MUTED);
    y += 76;
  } else {
    providers.forEach(p => {
      const b = billById(p.bill_id);
      ctx.font = "400 23px 'Plus Jakarta Sans', sans-serif";
      txt(fmtDate(p.payment_date), M, y + 34, "600 23px 'Plus Jakarta Sans', sans-serif", MUTED);
      txt(billTypeName(b ? b.bill_type_id : ""), M + 230, y + 34, "700 24px 'Plus Jakarta Sans', sans-serif", INK);
      const note = p.notes ? " — " + ellipsize(p.notes, 420) : "";
      txt(note, M + 470, y + 34, "400 22px 'Plus Jakarta Sans', sans-serif", MUTED);
      txt(fmtRp(p.amount), W - M, y + 34, "800 25px 'Plus Jakarta Sans', sans-serif", PINE, "right");
      y += 56;
    });
    y += 30;
  }

  /* Papan peringatan top-5 poin */
  const warnTitleH = 84;
  const warnH = warnTitleH + Math.max(1, top5.length) * 56 + 24;
  const wg = ctx.createLinearGradient(0, y, 0, y + warnH);
  wg.addColorStop(0, "#FFF6E3"); wg.addColorStop(1, "#FDEFD2");
  rr(M, y, CW, warnH, 22); ctx.fillStyle = wg; ctx.fill();
  ctx.strokeStyle = GOLD; ctx.lineWidth = 3; ctx.stroke();
  txt("PERINGATAN", M + 32, y + 44, "800 22px 'Plus Jakarta Sans', sans-serif", RED);
  txt("5 Poin Pelanggaran Terbanyak — Piket Kebersihan", M + 32, y + 78, "800 30px 'Plus Jakarta Sans', sans-serif", "#7A3B0E");
  let wy = y + warnTitleH + 16;
  if (!top5.length) {
    txt("Belum ada anggota yang berpoin.", M + 32, wy + 34, "400 24px 'Plus Jakarta Sans', sans-serif", "#6D4A12");
    wy += 56;
  }
  top5.forEach((t, idx) => {
    ctx.beginPath(); ctx.arc(M + 52, wy + 24, 21, 0, Math.PI * 2); ctx.fillStyle = RED; ctx.fill();
    txt(String(idx + 1), M + 52, wy + 32, "800 22px 'Plus Jakarta Sans', sans-serif", "#FFFFFF", "center");
    txt(ellipsize(t.profile.full_name, 640), M + 92, wy + 33, "800 26px 'Plus Jakarta Sans', sans-serif", INK);
    txt(t.points + " poin", W - M - 32, wy + 33, "800 26px 'Plus Jakarta Sans', sans-serif", RED, "right");
    wy += 56;
  });
  txt("Kelima nama di atas wajib piket membersihkan asrama sesuai kesepakatan.", M + 32, wy + 38, "600 22px 'Plus Jakarta Sans', sans-serif", "#6D4A12");
  y += warnH + 44;

  /* Footer */
  const footY = H - 132;
  ctx.fillStyle = INK; ctx.fillRect(0, footY, W, 132);
  ctx.fillStyle = GOLD; ctx.fillRect(0, footY, W, 5);
  txt("AL-MUFIDAH — Monitoring Asrama", W / 2, footY + 50, "700 30px Fraunces, Georgia, serif", "#EFE3BC", "center");
  txt("Dibuat otomatis pada " + fmtDate(todayISO()) + " • Saldo kas = selisih pembulatan iuran ke atas Rp500 terdekat", W / 2, footY + 86, "400 21px 'Plus Jakarta Sans', sans-serif", "#B9CFC2", "center");

  const blob = await new Promise(res => canvas.toBlob(res, "image/png"));
  if (!blob) throw new Error("Gagal membuat gambar PNG.");
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url; a.download = "rekap-al-mufidah-" + period + ".png";
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1200);
  toast("PNG rekap " + periodLabel(period) + " berhasil diunduh.");
}

/* ---------- Penampil berkas privat ---------- */
async function openFileViewer(ref, bucket, title, opts) {
  opts = opts || {};
  openModal(sheetHead(title || "Berkas", opts.subtitle || "") + '<div class="center muted small"><div class="spinner" style="margin:24px auto"></div>Memuat berkas privat…</div>');
  try {
    const url = await getSignedUrl(ref, bucket);
    const isPdf = /\.pdf($|\?)/i.test(ref) || url.startsWith("data:application/pdf");
    let body = "";
    if (isPdf) body = '<iframe class="pdf-view" src="' + esc(url) + '" title="Berkas PDF"></iframe>' +
      '<a class="btn btn-ghost btn-block mt-12" href="' + esc(url) + '" target="_blank" rel="noopener">Buka / Unduh PDF</a>';
    else body = '<div class="photo-view"><img src="' + esc(url) + '" alt="Berkas"></div>';
    if (opts.note) body += '<p class="small muted mt-12">' + esc(opts.note) + "</p>";
    if (opts.deleteAction) {
      body += '<button class="btn btn-danger btn-block mt-12" data-action="' + esc(opts.deleteAction) + '" ' +
        Object.keys(opts.deleteData || {}).map(k => 'data-' + k + '="' + esc(opts.deleteData[k]) + '"').join(" ") + ">🗑️ " + esc(opts.deleteLabel || "Hapus Berkas Ini") + "</button>";
    }
    body += '<button class="btn btn-ghost btn-block mt-8" data-action="close-modal">Tutup</button>';
    const sheet = document.querySelector("#modal-root .modal-sheet");
    if (sheet) sheet.innerHTML = '<div class="sheet-handle"></div>' + sheetHead(title || "Berkas", opts.subtitle || "") + body;
  } catch (e) {
    const sheet = document.querySelector("#modal-root .modal-sheet");
    if (sheet) sheet.innerHTML = '<div class="sheet-handle"></div>' + sheetHead(title || "Berkas") +
      '<div class="alert red"><span class="ic">⚠️</span><div>' + esc(e.message) + "</div></div>" +
      '<button class="btn btn-ghost btn-block mt-12" data-action="close-modal">Tutup</button>';
  }
}

/* ============================================================
   GANTI KATA SANDI & PANDUAN
   ============================================================ */
function renderGantiSandi() {
  return pageHead("Ganti Kata Sandi", "Jaga keamanan akun AL-MUFIDAH Anda") +
    '<div class="card mt-16"><form data-form="change-password">' +
      '<div class="field"><label>Kata Sandi Lama</label><input class="input" type="password" name="old_password" autocomplete="current-password" placeholder="••••••••"></div>' +
      '<div class="field"><label>Kata Sandi Baru</label><input class="input" type="password" name="new_password" required minlength="6" autocomplete="new-password" placeholder="Minimal 6 karakter"></div>' +
      '<div class="field"><label>Konfirmasi Kata Sandi Baru</label><input class="input" type="password" name="confirm_password" required minlength="6" autocomplete="new-password" placeholder="Ketik ulang kata sandi baru"></div>' +
      '<button class="btn btn-primary btn-block" type="submit">Simpan Kata Sandi Baru</button>' +
      '<p class="hint mt-12">Tips: gunakan kombinasi huruf &amp; angka yang tidak mudah ditebak. Jika lupa kata sandi, minta ketua/admin mereset melalui halaman Anggota.</p>' +
    "</form></div>";
}
function renderPanduan() {
  const demo = S.mode === "demo";
  let h = pageHead("Panduan & Bantuan", "Cara memakai AL-MUFIDAH dan penjelasan fitur") +
    '<div class="card mt-16"><div class="eyebrow">Untuk Semua</div>' +
    '<div class="kv"><span class="k">Masuk</span><span class="v" style="font-weight:600">Username + kata sandi (email internal username@asrama.local)</span></div>' +
    '<div class="kv"><span class="k">Daftar baru</span><span class="v" style="font-weight:600">Status “pending” sampai disetujui ketua/admin</span></div>' +
    '<div class="kv"><span class="k">Piket hari ini</span><span class="v" style="font-weight:600">Tampil di Beranda, ditandai keemasan</span></div>' +
    '<div class="kv"><span class="k">Absen mandiri</span><span class="v" style="font-weight:600">Foto + GPS Map dari web ini, foto terhapus setelah 7 hari</span></div>' +
    '<div class="kv"><span class="k">Pembayaran</span><span class="v" style="font-weight:600">Unggah bukti (maks. 2 MB), admin verifikasi</span></div>' +
    "</div>" +
    '<div class="card"><div class="eyebrow">Pembayaran — Cara Hitung</div>' +
    '<p class="small mt-8" style="color:#47564E;white-space:pre-line">1) Admin mengisi tarif per anggota (wajib) untuk BULOG atau WIFI DLL — hanya ada 2 jenis tagihan, satu jenis sekali per bulan. WIFI DLL adalah satu tarif gabungan untuk WIFI, PDAM, listrik, dan operasional lain. Total dari penyedia boleh dikosongkan.\n' +
    "2) Tarif itu diratakan sama ke semua anggota asrama aktif (termasuk Ketua/Admin yang berstatus anggota) dan langsung tercatat sebagai tagihan individu masing-masing. Bila total provider diisi, selisih (tarif × anggota − total provider) dicatat sebagai saldo kas.\n" +
    "3) Anggota yang dibebaskan bernominal Rp0. Sisa tagihan HANYA dibagi ulang bila admin memilih tombol “Bagi Ulang”.\n" +
    "4) Rekap bulanan (total, terkumpul, belum bayar, disetor, saldo kas) bersifat transparan bagi semua anggota dan dapat diekspor admin sebagai poster PNG.\n" +
    "5) Pembayaran bisa lewat QRIS statis per jenis (BULOG & WIFI DLL) yang diunggah pengurus: anggota mengunduh/memindai QR pada tagihannya, memasukkan nominal persis, lalu tetap mengunggah bukti transfer untuk diverifikasi.</p></div>" +
    '<div class="card"><div class="eyebrow">Kehadiran &amp; Foto GPS</div>' +
    '<p class="small mt-8" style="color:#47564E;white-space:pre-line">Anggota dapat absen mandiri pada kegiatan hari ini dengan memotret diri/aktivitas; aplikasi membakar peta GPS, koordinat, dan waktu ke foto. Foto disimpan privat dan terhapus otomatis setelah 1 minggu agar penyimpanan Supabase hemat — status Hadir/Izin/Sakit/Alpa tetap tercatat selamanya di riwayat.</p></div>' +
    '<div class="card"><div class="eyebrow">Keamanan Data</div>' +
    '<p class="small mt-8" style="color:#47564E;white-space:pre-line">Hak akses ditegakkan di server dengan Row Level Security (RLS) Supabase: anggota hanya dapat membaca pelanggaran, absen, dan tagihan miliknya sendiri (rekap total bersifat agregat/transparan). Bukti bayar &amp; foto absen berada di bucket privat — hanya pemilik dan pengurus yang dapat membuka, dan pengurus dapat menghapusnya.</p></div>';
  if (demo) {
    h += '<div class="card" style="border:1.5px dashed var(--gold-2);background:#FFFBEC"><div class="eyebrow">Mode Demo</div>' +
      '<p class="small mt-8 muted">Anda sedang memakai mode demo (data contoh di browser). Akun cepat: <b>ketua/ketua123</b>, <b>admin/admin123</b>, <b>budi/anggota123</b>.</p>' +
      '<div class="flex gap-8 mt-12"><button class="btn btn-ghost btn-sm flex-1" data-action="reset-demo">↺ Atur Ulang Data Demo</button></div></div>';
  } else {
    h += '<div class="card"><div class="eyebrow">Mode Supabase</div><p class="small mt-8 muted">Data tersimpan di Supabase Anda dengan RLS. Pengaturan &amp; pemasangan awal dijelaskan di berkas <b>README.md</b> pada folder proyek.</p></div>';
  }
  if (isAdminView()) {
    h += '<div class="card"><div class="eyebrow">Perawatan Penyimpanan</div>' +
      '<p class="small mt-8 muted">Foto absen GPS kedaluwarsa dapat dibersihkan sekarang. Bukti bayar dapat dihapus per item pada halaman Pembayaran setelah lunas.</p>' +
      '<button class="btn btn-ghost btn-block mt-12" data-action="att-cleanup">🧹 Bersihkan Foto Absen Kedaluwarsa</button></div>';
  }
  h += '<p class="footer-note">AL-MUFIDAH — Monitoring Asrama • Teratib, transparan, bersama.</p>';
  return h;
}
