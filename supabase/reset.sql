-- ============================================================================
-- RESET AL-MUFIDAH (opsional, hanya bila schema.sql gagal di tengah jalan —
-- mis. ERROR 42703: column "member_id" does not exist — karena tabel lama
-- dari percobaan sebelumnya sudah terlanjur terbentuk).
--
-- Cara pakai:
--   1. Tempelkan berkas ini ke SQL Editor Supabase, klik Run.
--      (Menghapus 11 tabel AL-MUFIDAH beserta isinya — aman bila proyek ini
--       memang baru dibuat khusus AL-MUFIDAH dan belum ada data penting.
--       Akun di Authentication TIDAK terhapus.)
--   2. Jalankan lagi seluruh supabase/schema.sql sampai berhasil.
--   3. Bila Anda sudah membuat user ketua@asrama.local SEBELUM skema jalan,
--      profilnya belum tentu dibuat trigger. Aktifkan dengan upsert ini:
--
--      insert into public.profiles (id, username, full_name, phone, role, status)
--      select id, 'ketua', 'Nama Ketua Asrama', '08xxxxxxxxxx', 'ketua', 'aktif'
--      from auth.users where email = 'ketua@asrama.local'
--      on conflict (id) do update
--        set role = 'ketua', status = 'aktif', full_name = excluded.full_name;
-- ============================================================================

drop table if exists
  public.provider_payments,
  public.bill_items,
  public.bills,
  public.bill_types,
  public.attendance,
  public.activities,
  public.duties,
  public.violations,
  public.violation_types,
  public.rules,
  public.profiles
cascade;

-- Bersihkan juga overload fungsi lama (penyebab ERROR 42725:
-- function public.is_admin() is not unique) dan fungsi-fungsi skema,
-- supaya schema.sql berikutnya membuatnya tunggal & bersih.
drop function if exists public.is_admin(uuid) cascade;
drop function if exists public.is_admin() cascade;
drop function if exists public.is_ketua(uuid) cascade;
drop function if exists public.is_ketua() cascade;
drop function if exists public.monthly_recap(text) cascade;
drop function if exists public.guard_profile_update() cascade;
drop function if exists public.guard_bill_item_update() cascade;
drop function if exists public.handle_new_user() cascade;
