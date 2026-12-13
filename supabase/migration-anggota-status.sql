-- ============================================================================
-- MIGRASI STATUS ANGGOTA (is_member) untuk proyek yang sudah berjalan.
-- Cara pakai: Supabase Dashboard → SQL Editor → tempel seluruh berkas ini → Run.
-- Aman dijalankan ulang; TIDAK menghapus data apa pun.
--
-- Setelah migrasi: pengurus yang TIDAK tinggal di asrama dapat dikosongkan
-- keanggotaannya dari halaman Anggota di aplikasi (checkbox keanggotaan).
-- ============================================================================

alter table public.profiles
  add column if not exists is_member boolean not null default true;

-- Semua profil aktif saat ini adalah penghuni asrama (termasuk ketua/admin).
update public.profiles set is_member = true where status = 'aktif';

-- Perbarui trigger penjaga: perubahan is_member hanya oleh pengurus.
create or replace function public.guard_profile_update()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if auth.role() = 'service_role' or session_user = 'postgres' then
    return new;
  end if;
  if new.role is distinct from old.role and not public.is_ketua() then
    raise exception 'Hanya Ketua Asrama yang dapat mengubah hak akses (role).';
  end if;
  if new.status is distinct from old.status and not public.is_admin() then
    raise exception 'Hanya pengurus yang dapat mengubah status akun.';
  end if;
  if new.is_member is distinct from old.is_member and not public.is_admin() then
    raise exception 'Hanya pengurus yang dapat mengubah keanggotaan asrama (is_member).';
  end if;
  if new.username is distinct from old.username and not public.is_admin() then
    raise exception 'Username tidak dapat diubah.';
  end if;
  if new.id is distinct from old.id then
    raise exception 'ID pengguna tidak dapat diubah.';
  end if;
  return new;
end;
$$;
drop trigger if exists trg_guard_profile on public.profiles;
create trigger trg_guard_profile
  before update on public.profiles
  for each row execute function public.guard_profile_update();

grant select, insert, update, delete on public.profiles to authenticated;

-- Verifikasi hasil (jalankan select ini, semua profil aktif harus is_member = true):
select username, full_name, role, status, is_member
from public.profiles
order by created_at;
