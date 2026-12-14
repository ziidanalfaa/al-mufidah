# 🚀 Checklist Produksi AL-MUFIDAH (Supabase + Publikasi)

Bagian yang sudah disiapkan di folder proyek:

- ✅ Aplikasi lengkap (mode demo terverifikasi semua fungsinya)
- ✅ Skema database + RLS + RPC + bucket privat: `supabase/schema.sql`
- ✅ Edge Functions: `supabase/functions/admin-users` dan `supabase/functions/cleanup-attendance`
- ✅ Paket rilis siap unggah: **`AL-MUFIDAH-release.zip`**

Yang tersisa adalah langkah yang membutuhkan **akun Anda sendiri** (gratis):

---

## Langkah 1 — Buat proyek Supabase (±5 menit)

1. Buka [supabase.com](https://supabase.com) → **Start your project** → buat proyek baru
   (nama proyek bebas, mis. `al-mufidah`; pilih region terdekat, mis. Singapore; simpan **Database Password** di tempat aman).
2. Tunggu proyek selesai dibuat ±2 menit.

## Langkah 2 — Jalankan skema database

1. Di dashboard proyek → **SQL Editor** → **New query**.
2. Salin seluruh isi berkas **`supabase/schema.sql`** dari folder proyek ini, tempel, klik **Run**.
   (Skema aman dijalankan ulang; membuat 13 tabel + RLS + 4 bucket privat + data awal BULOG & WIFI DLL.
   Bila muncul error seperti `column "member_id" does not exist`, berarti ada tabel lama dari percobaan
   sebelumnya: jalankan dulu `supabase/reset.sql`, lalu ulangi Langkah 2 ini.
   Untuk proyek yang dibuat dari skema versi sebelumnya, jalankan juga berurutan:
   `supabase/migration-pengumuman.sql`, `supabase/migration-anggota-status.sql`, lalu `supabase/migration-qris.sql`.)

## Langkah 3 — Buat akun Ketua pertama

1. **Authentication → Users → Add user** → isi:
   - Email: `ketua@asrama.local`
   - Password: tentukan sendiri (minimal 6 karakter)
   - Centang **Auto Confirm User**
2. **SQL Editor**, jalankan:

   ```sql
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

   Baris terakhir harus menunjukkan role `ketua` dan status `aktif`
   (bukan `pending`).

3. **Authentication → Providers → Email**: matikan **Confirm email**.

## Langkah 4 — Kirim 2 nilai ini ke saya (aman dibagikan)

Dari **Project Settings → API** ambil:

- **Project URL** (bentuknya `https://xxxxx.supabase.co`)
- **anon key** (kunci publik; memang dirancang untuk tampil di browser)

⛔ **Jangan pernah mengirim `service_role key`** ke siapa pun, termasuk ke saya.
⚠️ **Jangan mengirim Database Password** ke siapa pun.

Setelah menerima keduanya, konfigurasi di `supabase-config.js` saya isi dan aplikasi beralih dari mode demo ke data nyata.

## Langkah 5 — Pasang Edge Functions (di komputer Anda)

Sekali saja, dengan Supabase CLI:

```powershell
npm i -g supabase
supabase login
supabase link --project-ref <PROJECT_REF>
supabase functions deploy admin-users
supabase functions deploy cleanup-attendance
supabase secrets set CRON_SECRET=<ganti-dengan-kalimat-acak>
```

Fungsi-fungsinya: `admin-users` = tambah anggota / reset kata sandi / hapus akun nonaktif oleh pengurus; `cleanup-attendance` = hapus foto GPS kedaluwarsa.

## Langkah 6 — Jadwalkan pembersihan foto (harian, gratis)

Di [cron-job.org](https://cron-job.org) buat tugas harian:

- URL: `https://<PROJECT_REF>.supabase.co/functions/v1/cleanup-attendance`
- Method: `POST`
- Header: `x-cron-secret: <CRON_SECRET dari Langkah 5>`

## Langkah 7 — Publikasikan situs (HTTPS, agar kamera/GPS HP berfungsi)

Pilih salah satu:

- **Netlify** (paling cepat): buka app.netlify.com → **Add new site → Import an existing project** tidak perlu; cukup seret-udi berkas **`AL-MUFIDAH-release.zip`** ke halaman *Sites* — situs langsung online dengan alamat HTTPS.
- **GitHub Pages**: buat repo, unggah isi proyek, aktifkan Pages dari branch `main`.
- **Vercel**: impor folder proyek sebagai proyek statis baru.

Setelah online: login sebagai `ketua` dengan kata sandi yang dibuat di Langkah 3, lalu mulai tambah anggota lewat menu **Anggota**.

---

### Ringkasan alur setelah produksi

1. Anggota **Daftar Baru** di aplikasi → status *menunggu konfirmasi*.
2. Ketua/Admin **Setujui** di menu Anggota → anggota bisa login.
3. Semua data (pelanggaran, piket, absen, pembayaran) tersimpan di Supabase
   dan hanya bisa diakses sesuai hak RLS masing-masing pengguna.
