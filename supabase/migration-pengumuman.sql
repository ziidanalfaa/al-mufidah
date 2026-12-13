-- ============================================================================
-- MIGRASI PENGUMUMAN untuk proyek yang sudah terpasang schema.sql sebelumnya.
-- Cara pakai: Supabase Dashboard → SQL Editor → tempel seluruh berkas ini → Run.
-- (Aman dijalankan ulang; tidak menghapus data lain.)
-- ============================================================================

create table if not exists public.announcements (
  id         uuid primary key default gen_random_uuid(),
  title      text not null,
  content    text not null,
  is_active  boolean not null default true,
  created_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
alter table public.announcements add column if not exists updated_at timestamptz not null default now();

alter table public.announcements enable row level security;

grant usage on schema public to anon, authenticated;
grant select, insert, update, delete on public.announcements to authenticated;

drop policy if exists announcements_select on public.announcements;
create policy announcements_select on public.announcements for select to authenticated
  using (is_active or public.is_admin());
drop policy if exists announcements_write on public.announcements;
create policy announcements_write on public.announcements for all to authenticated
  using (public.is_admin()) with check (public.is_admin());

insert into public.announcements (title, content, is_active)
select 'Selamat Datang di AL-MUFIDAH',
       'Assalamu''alaikum warahmatullah.' || chr(10) || chr(10) ||
       'Terima kasih telah masuk ke aplikasi monitoring asrama AL-MUFIDAH.' || chr(10) || chr(10) ||
       '• 5 anggota dengan poin pelanggaran terbanyak wajib piket membersihkan asrama sesuai kesepakatan — lihat papan peringatannya di halaman Pelanggaran.' || chr(10) ||
       '• Pembayaran hanya ada 2 jenis: BULOG dan WIFI DLL. Unggah bukti transfer Anda sebelum jatuh tempo.' || chr(10) ||
       '• Absen kegiatan hari ini bisa dilakukan mandiri dengan foto GPS melalui halaman Absen.' || chr(10) || chr(10) ||
       'Mari kita jaga kebersihan, ketertiban, dan kekompakan asrama bersama.',
       true
where not exists (select 1 from public.announcements where title = 'Selamat Datang di AL-MUFIDAH');
