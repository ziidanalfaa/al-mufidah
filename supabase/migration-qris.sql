-- ============================================================================
-- MIGRASI QRIS (2 slot: BULOG & WIFI DLL) untuk proyek yang sudah berjalan.
-- Cara pakai: Supabase Dashboard → SQL Editor → tempel seluruh berkas ini → Run.
-- Aman dijalankan ulang; tidak menghapus data apa pun.
-- Setelah migrasi: unggah gambar QRIS tiap jenis dari halaman Pembayaran
-- (mode Pengelola → kartu QRIS Asrama).
-- ============================================================================

create table if not exists public.qris_settings (
  id            uuid primary key default gen_random_uuid(),
  bill_type_id  uuid not null unique references public.bill_types (id) on delete cascade,
  merchant_name text not null default '',
  image_path    text not null,
  image_name    text not null default '',
  created_by    uuid references public.profiles (id) on delete set null,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now()
);

alter table public.qris_settings enable row level security;

grant usage on schema public to anon, authenticated, service_role;
grant select, insert, update, delete on public.qris_settings to authenticated, service_role;

drop policy if exists qris_select on public.qris_settings;
create policy qris_select on public.qris_settings for select to authenticated using (true);
drop policy if exists qris_write on public.qris_settings;
create policy qris_write on public.qris_settings for all to authenticated
  using (public.is_admin()) with check (public.is_admin());

insert into storage.buckets (id, name, public) values
  ('qris-images', 'qris-images', false)
on conflict (id) do update set public = false;

drop policy if exists qr_select on storage.objects;
create policy qr_select on storage.objects for select to authenticated
  using (bucket_id = 'qris-images');
drop policy if exists qr_insert on storage.objects;
create policy qr_insert on storage.objects for insert to authenticated
  with check (bucket_id = 'qris-images' and public.is_admin());
drop policy if exists qr_update on storage.objects;
create policy qr_update on storage.objects for update to authenticated
  using (bucket_id = 'qris-images' and public.is_admin())
  with check (bucket_id = 'qris-images' and public.is_admin());
drop policy if exists qr_delete on storage.objects;
create policy qr_delete on storage.objects for delete to authenticated
  using (bucket_id = 'qris-images' and public.is_admin());
