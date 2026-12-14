# 🏠 AL-MUFIDAH — Aplikasi Web Monitoring Asrama

Aplikasi web satu halaman (HTML/CSS/JavaScript murni, tanpa proses build) untuk **1 Ketua Asrama, admin yang ditambah ketua, dan seluruh anggota**. Seluruh antarmuka berbahasa Indonesia, mobile-first (nyaman di HP, navigasi bawah jempol), dengan tema elegan hijau pinus + emas yang tetap nyaman di mata.

Backend memakai **Supabase** (Auth + PostgreSQL + Row Level Security + Storage privat). Hak akses ditegakkan di server oleh RLS — bukan hanya menyembunyikan tombol.

---

## 🚀 Cara Menjalankan Cepat (Mode Demo)

Tanpa Supabase pun aplikasi langsung bisa dicoba:

1. Buka folder proyek ini, jalankan server statis apa pun, misalnya:

   ```powershell
   npx serve .
   # atau: python -m http.server 8000
   ```

2. Buka `http://localhost:3000` (sesuaikan dengan port server Anda).
3. Masuk dengan akun demo (ketuk tombol cepat di layar masuk):

   | Peran   | Username | Kata Sandi    |
   |---------|----------|---------------|
   | Ketua   | `ketua`  | `ketua123`    |
   | Admin   | `admin`  | `admin123`    |
   | Anggota | `budi`, `siti`, `agus`, `dewi`, `rina`, `joko`, `fitri`, `dedi` | `anggota123` |

   Di mode demo data contoh (anggota, aturan, pelanggaran, piket, kegiatan, tagihan) tersimpan di `localStorage` browser. Gunakan **Panduan & Bantuan → Atur Ulang Data Demo** untuk mengembalikan ke kondisi awal.

---

## 🗄️ Pemasangan Supabase (Produksi)

### 1) Buat proyek & jalankan skema
1. Buat proyek baru di [supabase.com](https://supabase.com).
2. Buka **SQL Editor**, tempelkan seluruh isi [`supabase/schema.sql`](supabase/schema.sql), lalu **Run**.
   Skema membuat 13 tabel (`profiles`, `rules`, `violation_types`, `violations`, `duties`, `activities`, `attendance`, `bill_types`, `bills`, `bill_items`, `provider_payments`, `announcements`, `qris_settings`), RLS, trigger penjaga, RPC rekap, dan 4 bucket storage privat (`payment-proofs`, `attendance-photos`, `provider-receipts`, `qris-images`), plus data awal jenis tagihan (hanya 2: BULOG dan WIFI DLL) dan jenis pelanggaran. Untuk proyek yang sudah terpasang skema sebelumnya, jalankan `supabase/migration-pengumuman.sql`, `supabase/migration-anggota-status.sql`, dan `supabase/migration-qris.sql` sesuai urutan fitur yang belum ada.

### 2) Buat Ketua Asrama pertama (hanya sekali)
1. **Authentication → Users → Add user**: isi email `ketua@asrama.local`, kata sandi pilihan Anda, centang *Auto Confirm User*.
2. **SQL Editor**, jalankan (ganti nama/no. HP sesuai kebutuhan):

   ```sql
   -- Trigger penjaga dinonaktifkan sesaat agar perubahan role/status
   -- dari SQL Editor (bukan sesi login aplikasi) tidak terhalang.
   alter table public.profiles disable trigger trg_guard_profile;

   insert into public.profiles (id, username, full_name, phone, role, status)
   select id, 'ketua', 'Nama Ketua Asrama', '08xxxxxxxxxx', 'ketua', 'aktif'
   from auth.users where email = 'ketua@asrama.local'
   on conflict (id) do update
     set full_name = excluded.full_name, phone = excluded.phone,
         role = 'ketua', status = 'aktif';

   alter table public.profiles enable trigger trg_guard_profile;

   select username, full_name, role, status
   from public.profiles where username = 'ketua';
   ```

   Hasil select terakhir harus menunjukkan role `ketua` dan status `aktif`.
   (Profil `pending` juga dibuat otomatis oleh trigger `handle_new_user` bila user dibuat setelah skema terpasang; blok di atas menaikkannya menjadi ketua/aktif. Bila `schema.sql` sempat gagal di tengah jalan, jalankan dulu `supabase/reset.sql`.)

### 3) Konfigurasikan aplikasi
Sunting [`supabase-config.js`](supabase-config.js) — isi **Project URL** dan **anon key** dari *Settings → API*:

```js
window.APP_CONFIG = {
  SUPABASE_URL: "https://xxxxxxxxxxxx.supabase.co",
  SUPABASE_ANON_KEY: "eyJhbGciOiJIUzI1NiIs...",
  APP_NAME: "AL-MUFIDAH"
};
```

> Bila kedua nilai dikosongkan, aplikasi berjalan dalam **mode demo** seperti di atas.

Di Supabase, pada **Authentication → Providers → Email**, matikan *Confirm email* (aplikasi ini memakai email internal `username@asrama.local`, jadi konfirmasi email tidak diperlukan dan pendaftaran langsung masuk status *pending*).

### 4) Pasang Edge Functions (untuk tambah/reset/hapus akun & pembersihan foto)
Fitur admin “tambah anggota”, “reset kata sandi anggota”, dan “hapus akun nonaktif permanen” membutuhkan *service role*, sehingga dilakukan lewat Edge Function [`supabase/functions/admin-users`](supabase/functions/admin-users/index.ts) — kunci service **tidak pernah** ditulis di sisi browser.

```powershell
npm i -g supabase
supabase link --project-ref <PROJECT_REF>
supabase functions deploy admin-users
supabase functions deploy cleanup-attendance
supabase secrets set CRON_SECRET=<ganti-dengan-rahasia-acak>
```

### 5) Jadwalkan pembersihan foto absen (setiap hari)
Foto absen mandiri terhapus otomatis setelah 7 hari. Untuk mode Supabase, panggil Edge Function [`cleanup-attendance`](supabase/functions/cleanup-attendance/index.ts) terjadwal — mis. [cron-job.org](https://cron-job.org) (gratis), setiap hari:

- URL: `https://<PROJECT_REF>.supabase.co/functions/v1/cleanup-attendance`
- Method: `POST`
- Header: `x-cron-secret: <CRON_SECRET Anda>`

Alternatif manual: ketua/admin menekan **Bersihkan Foto Kedaluwarsa** di halaman Absen/Panduan (membutuhkan Edge Function terpasang).

### 6) Publikasikan
Unggah folder proyek ke **GitHub Pages / Netlify / Vercel statis** mana pun, atau sajikan lewat server statis apa saja. Tidak ada proses build. Untuk kamera/GPS di HP, situs **wajib HTTPS** (kecuali `localhost`) — semua host di atas sudah HTTPS.

---

## 🔐 Login & Hak Akses

- Login memakai **username + kata sandi**; username dipetakan otomatis ke email internal `username@asrama.local`.
- **Pendaftaran mandiri** (`Daftar Baru`) membuat akun berstatus **`pending`** — tidak bisa dipakai sampai disetujui ketua/admin di halaman Anggota.
- Peran: **`ketua`** (satu orang; hanya ketua yang dapat menambah/mengubah admin — ditegakkan trigger database + Edge Function), **`admin`**, dan **`anggota`**.
- **RLS di server**: anggota hanya dapat membaca pelanggaran, absen, dan rincian tagihan **miliknya sendiri**. Trigger `guard_bill_item_update` mencegah anggota melunaskan tagihan sendiri atau mengubah nominal lewat API. Rekap pembayaran bersifat **agregat transparan** lewat RPC `monthly_recap` (tanpa data per orang).
- Bukti bayar & foto absen di **bucket privat**: hanya pemiliknya (folder `auth.uid()`) dan pengurus yang dapat membuka (signed URL 1 jam). Admin dapat menghapus bukti/foto agar penyimpanan Supabase hemat.

## ✨ Fitur per Halaman

**Pengurus (Ketua/Admin):** Beranda (ringkasan, piket hari ini, antrean verifikasi, tunggakan, saldo kas), Anggota, Aturan, Pelanggaran, Piket, Absen, Pembayaran, Pengumuman.
**Anggota:** Beranda (tagihan belum lunas, total poin, piket saya, kehadiran), Aturan, Pelanggaran (milik sendiri), Piket, Absen, Pembayaran, Pengumuman, Ganti Kata Sandi.

### 👥 Data Anggota
Tambah (akun langsung aktif), ubah nama/no. HP, ubah peran (khusus ketua), nonaktifkan/aktifkan, reset kata sandi, dan hapus permanen khusus akun **nonaktif**. Pendaftar mandiri muncul di bagian *Menunggu Konfirmasi* untuk disetujui/ditolak. Ada tombol 💬 untuk chat WhatsApp anggota. Status **anggota asrama** (`is_member`) terpisah dari role: Ketua/Admin yang tinggal di asrama tetap dicentang di sini sehingga ikut terdata pada tagihan, piket, absen, dan poin; hanya pengurus yang dapat mengubahnya (ditegakkan trigger database). Untuk proyek yang sudah berjalan, jalankan `supabase/migration-anggota-status.sql`.

### 📜 Aturan Asrama — admin mengelola (judul, kategori, isi, urutan), anggota membaca.

### ⚠️ Poin Pelanggaran
Admin mengelola jenis + poinnya, mencatat pelanggaran (anggota, jenis, tanggal, catatan) — **poin & nama jenis disalin ke catatan saat disimpan** sehingga riwayat tidak berubah bila jenis diubah. Admin melihat peringkat poin (dengan medali 1–2–3); anggota hanya melihat total & riwayatnya sendiri. Di bagian atas halaman ada **papan peringatan**: 5 anggota berpoin terbanyak wajib piket membersihkan asrama sesuai kesepakatan.

### 📢 Papan Pengumuman
Pengumuman aktif tampil sebagai **popup saat pengguna masuk web** (dapat ditutup dengan tombol ✕) — sekali untuk setiap pengumuman baru per perangkat. Admin mengelola judul, isi, dan status aktif/nonaktif di halaman Pengumuman; anggota membacanya di sana juga.

### 🧹 Jadwal Piket (Senin–Minggu)
Admin mengisi manual per hari/tugas/anggota **atau** menekan *Bagikan Acak Merata* — seluruh slot diacak dan dibagi bergiliran sehingga selisih antaranggota maksimal 1 (pratinjau distribusi ditampilkan sebelum diterapkan). Semua anggota dapat melihat; piket hari ini tampil di beranda (hari ini ditandai keemasan, milik saya ditandai “SAYA”).

### ✅ Absen Kegiatan + Foto GPS Mandiri
Admin membuat kegiatan (nama, tanggal), mengisi **Hadir / Izin / Sakit / Alpa** per anggota dengan satu ketukan, dan tombol **Tandai Semua Hadir**. Rekap persentase kehadiran per anggota tampil otomatis.
Anggota dapat **absen mandiri**: aplikasi menampilkan peta GPS (Leaflet/OpenStreetMap), memotret dengan kamera HP, lalu membakar peta-mini + koordinat + waktu ke foto. Foto disimpan privat dan **terhapus otomatis setelah 7 hari** — status absen tetap tercatat.

### 💳 Pembayaran Bulanan (tanpa payment gateway)
- Jenis tagihan hanya **2**: **BULOG** dan **WIFI DLL**. `WIFI DLL` adalah satu total gabungan untuk WIFI, PDAM, listrik, dan operasional lain — admin memasukkannya sebagai satu tagihan per bulan, bukan tagihan terpisah-pisah (dikonfigurasi sebagai `bill_types`).
- **QRIS statis per jenis**: pengurus mengunggah satu gambar QRIS merchant untuk BULOG dan satu untuk WIFI DLL (halaman Pembayaran → kartu QRIS Asrama). Anggota menekan **Bayar pakai QRIS** pada tagihannya, melihat/memindai QR sesuai jenisnya, atau **mengunduhnya sebagai PNG** berisi nominal tagihan — lalu tetap mengunggah bukti untuk diverifikasi admin (tidak ada payment gateway).
- Admin mengisi **tarif per anggota (wajib) + jatuh tempo** per bulan; tarif itu diratakan sama ke semua anggota asrama aktif dan langsung tercatat sebagai tagihan individu masing-masing. **Total dari penyedia bersifat opsional**: bila diisi, selisih `(tarif × jumlah anggota) − total provider` dicatat sebagai **saldo kas**; bila dikosongkan, total tagihan adalah tarif × jumlah anggota. Satu jenis hanya sekali per bulan (`unique(bill_type_id, period)`).
- Admin dapat **mengubah nominal per anggota** (selisih masuk saldo kas) atau **membebaskan** anggota — total yang dibebaskan **hanya dibagi ulang bila admin memilih** tombol *Bagi Ulang* (dengan pratinjau perhitungan).
- Status: **Belum Bayar → Menunggu Verifikasi → Lunas / Ditolak** (dengan alasan). Admin dapat **menandai lunas langsung (tunai)** dan **menghapus bukti** untuk menghemat storage.
- Tunggalan bulan-bulan sebelumnya ditampilkan khusus (**Tunggakan**).
- Admin mencatat **setoran ke penyedia** (tanggal, nominal, foto struk) per tagihan.
- **Rekap bulanan transparan** bagi semua anggota: total tagihan, terkumpul, belum dibayar, sudah disetor, saldo kas — dan dapat **diekspor admin sebagai poster PNG** A4 bertema AL-MUFIDAH (ringkasan, rincian per jenis & per anggota, setoran penyedia, dan papan peringatan top-5 poin).
- Nominal selalu disimpan sebagai **bilangan bulat rupiah**. Bukti transfer maks. **2 MB (JPG/PNG/PDF)** di bucket privat.

## 🗂️ Struktur Proyek

```
index.html                  — kerangka aplikasi (SPA)
supabase-config.js          — URL & anon key Supabase (kosong = mode demo)
css/style.css               — tema elegan mobile-first
js/utils.js                 — format rupiah/tanggal, modal, toast, validasi berkas
js/seed.js                  — data contoh mode demo
js/store.js                 — lapisan data: demo (localStorage) / Supabase (Auth+RLS+Storage)
js/camera.js                — kamera + GPS + Leaflet untuk absen mandiri
js/pages2.js                — halaman Piket, Absen, Pembayaran, Ganti Sandi, Panduan
js/app.js                   — auth, layout, router, Beranda/Anggota/Aturan/Pelanggaran, event global
supabase/schema.sql         — skema DB + RLS + RPC + bucket + data awal
supabase/functions/
  admin-users/index.ts      — buat user / reset sandi / hapus user (service role)
  cleanup-attendance/index.ts — hapus foto GPS kedaluwarsa (terjadwal)
```

## 🎨 Tema

Elegan & gagah namun nyaman di mata: hijau pinus pekat (`#17463A`) dengan aksen emas lembut (`#C6A15B`) di atas latar krem hangat (`#F6F1E7`), tipografi **Plus Jakarta Sans** + **Fraunces** untuk angka/judul tampilan, target sentuh ≥ 44–48 px, navigasi bawah untuk jempol di HP, dan bottom-sheet untuk formulir. Seluruh antarmuka berbahasa Indonesia.
