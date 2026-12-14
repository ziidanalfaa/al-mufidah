/* ============================================================
   Data contoh untuk MODE DEMO (tanpa Supabase).
   Akun demo:
     ketua   / ketua123    (Ketua Asrama)
     admin   / admin123    (Admin)
     budi    / anggota123  (Anggota, juga: siti, agus, dewi, rina, joko, fitri, dedi)
   ============================================================ */
"use strict";

function seedDemo() {
  const now = new Date();
  const daysAgoISO = (n) => {
    const d = new Date(now.getFullYear(), now.getMonth(), now.getDate() - n);
    return d.getFullYear() + "-" + pad2(d.getMonth() + 1) + "-" + pad2(d.getDate());
  };
  const curPeriod = thisPeriod();
  const prevDate = new Date(now.getFullYear(), now.getMonth() - 1, 1);
  const prevPeriod = prevDate.getFullYear() + "-" + pad2(prevDate.getMonth() + 1);

  const profiles = [
    { id: "u-ketua", username: "ketua", full_name: "Muhammad Ridwan", phone: "081234567801", role: "ketua", status: "aktif", is_member: true, created_at: daysAgoISO(220) },
    { id: "u-admin", username: "admin", full_name: "Sari Wulandari", phone: "081234567802", role: "admin", status: "aktif", is_member: true, created_at: daysAgoISO(210) },
    { id: "u-budi", username: "budi", full_name: "Budi Santoso", phone: "081234567803", role: "anggota", status: "aktif", is_member: true, created_at: daysAgoISO(180) },
    { id: "u-siti", username: "siti", full_name: "Siti Nurhaliza", phone: "081234567804", role: "anggota", status: "aktif", is_member: true, created_at: daysAgoISO(175) },
    { id: "u-agus", username: "agus", full_name: "Agus Purnomo", phone: "081234567805", role: "anggota", status: "aktif", is_member: true, created_at: daysAgoISO(170) },
    { id: "u-dewi", username: "dewi", full_name: "Dewi Lestari", phone: "081234567806", role: "anggota", status: "aktif", is_member: true, created_at: daysAgoISO(160) },
    { id: "u-rina", username: "rina", full_name: "Rina Amelia", phone: "081234567807", role: "anggota", status: "aktif", is_member: true, created_at: daysAgoISO(150) },
    { id: "u-joko", username: "joko", full_name: "Joko Prasetyo", phone: "081234567808", role: "anggota", status: "aktif", is_member: true, created_at: daysAgoISO(140) },
    { id: "u-fitri", username: "fitri", full_name: "Fitri Rahmawati", phone: "081234567809", role: "anggota", status: "aktif", is_member: true, created_at: daysAgoISO(90) },
    { id: "u-dedi", username: "dedi", full_name: "Dedi Kurniawan", phone: "081234567810", role: "anggota", status: "aktif", is_member: true, created_at: daysAgoISO(60) },
    { id: "u-bambang", username: "bambang", full_name: "Bambang Sutrisno", phone: "081234567811", role: "anggota", status: "nonaktif", created_at: daysAgoISO(300) },
    { id: "u-eko", username: "eko", full_name: "Eko Wijayanto", phone: "081234567812", role: "anggota", status: "pending", created_at: daysAgoISO(2) }
  ];
  const credentials = {
    ketua: "ketua123", admin: "admin123",
    budi: "anggota123", siti: "anggota123", agus: "anggota123", dewi: "anggota123",
    rina: "anggota123", joko: "anggota123", fitri: "anggota123", dedi: "anggota123",
    bambang: "anggota123", eko: "anggota123"
  };
  const active = profiles.filter(p => p.status === "aktif" && p.is_member);

  const rules = [
    { id: uid(), title: "Jam Malam & Ketertiban", category: "Ketertiban", content: "Pintu asrama dikunci pukul 22.00 WIB. Anggota yang pulang melewati jam malam wajib melapor kepada pengurus dan mencatatnya di buku tamu/piket.", sort_order: 1, created_at: daysAgoISO(200) },
    { id: uid(), title: "Kebersihan Kamar & Lingkungan", category: "Kebersihan", content: "Kamar wajib bersih dan rapi setiap hari. Area bersama (dapur, teras, kamar mandi) dibersihkan sesuai jadwal piket. Sampah dibuang ke tempat sampah yang ditentukan, bukan ke selokan.", sort_order: 2, created_at: daysAgoISO(200) },
    { id: uid(), title: "Tamu & Menginap", category: "Ketertiban", content: "Tamu laki-laki/perempuan bukan penghuni hanya boleh diterima di ruang tamu sampai pukul 21.00. Menginap di luar asrama lebih dari 2 malam wajib izin tertulis/presensi kepada ketua asrama.", sort_order: 3, created_at: daysAgoISO(198) },
    { id: uid(), title: "Penggunaan Air & Listrik", category: "Fasilitas", content: "Matikan keran, lampu, dan kipas angin bila tidak digunakan. Kerusakan fasilitas segera dilaporkan ke pengurus agar tidak menjadi beban bersama.", sort_order: 4, created_at: daysAgoISO(198) },
    { id: uid(), title: "Kegiatan Wajib & Absensi", category: "Kegiatan", content: "Seluruh anggota wajib mengikuti kegiatan asrama (kerja bakti, rapat, pengajian/pembinaan). Berhalangan wajib izin/sakit dengan pemberitahuan sebelum kegiatan dimulai.", sort_order: 5, created_at: daysAgoISO(195) },
    { id: uid(), title: "Pembayaran Iuran", category: "Pembayaran", content: "Pembayaran iuran (asrama, air, listrik, wifi, beras) dilakukan sebelum tanggal jatuh tempo yang diumumkan pengurus. Bukti transfer diunggah melalui aplikasi dan akan diverifikasi admin.", sort_order: 6, created_at: daysAgoISO(195) }
  ];

  const violation_types = [
    { id: "vt-1", name: "Terlambat pulang melewati jam malam", points: 10, description: "Pulang setelah pukul 22.00 tanpa izin", is_active: true },
    { id: "vt-2", name: "Tidak piket / mangkir piket", points: 15, description: "Tidak melaksanakan piket sesuai jadwal tanpa izin", is_active: true },
    { id: "vt-3", name: "Kamar tidak bersih saat inspeksi", points: 10, description: "Sampah menumpuk / kamar sangat berantakan", is_active: true },
    { id: "vt-4", name: "Tidak mengikuti kegiatan wajib", points: 20, description: "Alpa kegiatan asrama", is_active: true },
    { id: "vt-5", name: "Merokok di area terlarang", points: 25, description: "Merokok di kamar/dalam asrama", is_active: true },
    { id: "vt-6", name: "Membuat gaduh larut malam", points: 10, description: "Kebisingan mengganggu anggota lain", is_active: true }
  ];

  const violations = [
    { id: uid(), member_id: "u-budi", member_name: "Budi Santoso", violation_type_id: "vt-4", type_name: "Tidak mengikuti kegiatan wajib", points: 20, violation_date: daysAgoISO(9), notes: "Alpa kerja bakti hari Minggu, tanpa kabar.", created_by: "u-admin", created_at: daysAgoISO(9) },
    { id: uid(), member_id: "u-budi", member_name: "Budi Santoso", violation_type_id: "vt-1", type_name: "Terlambat pulang melewati jam malam", points: 10, violation_date: daysAgoISO(4), notes: "Pulang pukul 22.40 dari rumah saudara.", created_by: "u-admin", created_at: daysAgoISO(4) },
    { id: uid(), member_id: "u-joko", member_name: "Joko Prasetyo", violation_type_id: "vt-2", type_name: "Tidak piket / mangkir piket", points: 15, violation_date: daysAgoISO(6), notes: "Piket Rabu tidak dilaksanakan, dapur kotor.", created_by: "u-admin", created_at: daysAgoISO(6) },
    { id: uid(), member_id: "u-rina", member_name: "Rina Amelia", violation_type_id: "vt-3", type_name: "Kamar tidak bersih saat inspeksi", points: 10, violation_date: daysAgoISO(12), notes: "Sampah di sudut kamar belum dibuang saat inspeksi.", created_by: "u-ketua", created_at: daysAgoISO(12) },
    { id: uid(), member_id: "u-agus", member_name: "Agus Purnomo", violation_type_id: "vt-1", type_name: "Terlambat pulang melewati jam malam", points: 10, violation_date: daysAgoISO(2), notes: "Terlambat 20 menit, sudah melapor petugas piket.", created_by: "u-admin", created_at: daysAgoISO(2) }
  ];

  const duties = [];
  const tasksByDay = {
    1: ["Menyapu teras & halaman depan", "Membersihkan dapur"],
    2: ["Mengepel lorong & ruang tengah"],
    3: ["Membersihkan kamar mandi & WC"],
    4: ["Menyapu teras & halaman depan", "Membuang sampah"],
    5: ["Membersihkan dapur & tempat cuci"],
    6: ["Mengepel lorong & ruang tengah", "Membersihkan kamar mandi & WC"],
    7: ["Kerja bakti lingkungan asrama"]
  };
  let di = 0;
  for (let d = 1; d <= 7; d++) {
    tasksByDay[d].forEach((task) => {
      const m = active[di % active.length];
      duties.push({ id: uid(), day_of_week: d, task: task, member_id: m.id });
      di++;
    });
  }

  const activities = [
    { id: "act-1", name: "Kerja Bakti Minggu Pagi", activity_date: daysAgoISO(2), description: "Membersihkan halaman dan selokan", created_by: "u-admin", created_at: daysAgoISO(10) },
    { id: "act-2", name: "Rapat Pengurus & Anggota", activity_date: daysAgoISO(5), description: "Pembahasan iuran bulan berjalan", created_by: "u-admin", created_at: daysAgoISO(12) },
    { id: "act-3", name: "Pengajian Rutin & Pembinaan", activity_date: todayISO(), description: "Wajib bagi seluruh anggota", created_by: "u-admin", created_at: daysAgoISO(7) },
    { id: "act-4", name: "Inspeksi Kebersihan Kamar", activity_date: daysAgoISO(-3), description: "Dijadwalkan tiga hari lagi", created_by: "u-ketua", created_at: daysAgoISO(1) }
  ];

  const attendance = [];
  active.forEach((m, idx) => {
    attendance.push({ id: uid(), activity_id: "act-1", member_id: m.id, status: idx === 6 ? "izin" : "hadir", notes: idx === 6 ? "Acara keluarga" : "", photo_url: null, photo_expires_at: null, latitude: null, longitude: null, accuracy: null, method: "admin", checked_at: daysAgoISO(2), created_by: "u-admin" });
    attendance.push({ id: uid(), activity_id: "act-2", member_id: m.id, status: idx === 3 ? "alpa" : (idx === 5 ? "sakit" : "hadir"), notes: "", photo_url: null, photo_expires_at: null, latitude: null, longitude: null, accuracy: null, method: "admin", checked_at: daysAgoISO(5), created_by: "u-admin" });
  });
  attendance.push({ id: uid(), activity_id: "act-3", member_id: "u-budi", status: "hadir", notes: "Absen mandiri dari lokasi kegiatan", photo_url: null, photo_expires_at: null, latitude: -6.2, longitude: 106.8, accuracy: 18, method: "mandiri", checked_at: now.toISOString(), created_by: "u-budi" });

  // Pembayaran hanya dibagi 2: BULOG dan WIFI DLL (satu total gabungan operasional).
  const bill_types = [
    { id: "bt-bulog", name: "BULOG", group_name: "Beras / Konsumsi", description: "Iuran beras BULOG", is_active: true },
    { id: "bt-wifidll", name: "WIFI DLL", group_name: "Operasional Asrama", description: "Gabungan WIFI, PDAM, listrik, dan operasional lain — dimasukkan admin sebagai satu total", is_active: true }
  ];

  function makeBill(typeId, period, total, due, paidCount, menungguCount) {
    const n = active.length;
    const per = ceilTo500(total / n);
    const bill = {
      id: uid(), bill_type_id: typeId, period: period, total_amount: total,
      due_date: due, per_member_amount: per, member_count: n,
      rounding_surplus: per * n - total, notes: "", created_by: "u-admin", created_at: daysAgoISO(15)
    };
    const items = active.map((m, i) => {
      let st = "belum_bayar";
      if (i < paidCount) st = "lunas";
      else if (i < paidCount + (menungguCount || 0)) st = "menunggu";
      return {
        id: uid(), bill_id: bill.id, member_id: m.id, amount: per, status: st,
        is_exempt: false, proof_url: null, proof_name: null, rejection_reason: "",
        paid_at: st === "lunas" ? daysAgoISO(8) : null,
        verified_at: st === "lunas" ? daysAgoISO(8) : null, verified_by: st === "lunas" ? "u-admin" : null
      };
    });
    return { bill, items };
  }
  const b1 = makeBill("bt-bulog", curPeriod, 1200000, daysAgoISO(-5), 5, 1);
  const b2 = makeBill("bt-wifidll", curPeriod, 1865000, daysAgoISO(-5), 3, 1);
  const b3 = makeBill("bt-bulog", prevPeriod, 1150000, daysAgoISO(20), 6, 0);
  const b4 = makeBill("bt-wifidll", prevPeriod, 1760000, daysAgoISO(20), 7, 0);
  const bills = [b1.bill, b2.bill, b3.bill, b4.bill];
  const bill_items = [].concat(b1.items, b2.items, b3.items, b4.items);
  const provider_payments = [
    { id: uid(), bill_id: b2.bill.id, payment_date: daysAgoISO(3), amount: 350000, receipt_url: null, receipt_name: null, notes: "Setoran operasional WIFI DLL (tahap WIFI)", created_by: "u-admin", created_at: daysAgoISO(3) },
    { id: uid(), bill_id: b4.bill.id, payment_date: daysAgoISO(18), amount: 1760000, receipt_url: null, receipt_name: null, notes: "Setoran operasional WIFI DLL bulan lalu", created_by: "u-admin", created_at: daysAgoISO(18) }
  ];

  const announcements = [
    {
      id: "ann-welcome", title: "Selamat Datang di AL-MUFIDAH",
      content: "Assalamu'alaikum warahmatullah.\n\nTerima kasih telah masuk ke aplikasi monitoring asrama AL-MUFIDAH.\n\n• 5 anggota dengan poin pelanggaran terbanyak wajib piket membersihkan asrama sesuai kesepakatan — lihat papan peringatannya di halaman Pelanggaran.\n• Pembayaran hanya ada 2 jenis: BULOG dan WIFI DLL. Unggah bukti transfer Anda sebelum jatuh tempo.\n• Absen kegiatan hari ini bisa dilakukan mandiri dengan foto GPS melalui halaman Absen.\n\nMari kita jaga kebersihan, ketertiban, dan kekompakan asrama bersama.",
      is_active: true, created_by: "u-ketua", created_at: daysAgoISO(1), updated_at: daysAgoISO(1)
    }
  ];

  const qris_settings = [];

  return {
    profiles, credentials, rules, violation_types, violations, duties,
    activities, attendance, bill_types, bills, bill_items, provider_payments, announcements, qris_settings
  };
}
