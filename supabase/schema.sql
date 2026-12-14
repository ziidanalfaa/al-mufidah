-- ============================================================================
-- AL-MUFIDAH — Skema Database Supabase (PostgreSQL + Row Level Security)
-- Cara pasang: Supabase Dashboard → SQL Editor → tempel seluruh berkas ini → Run.
-- Berkas ini aman dijalankan ulang (idempoten). Penjelasan pemasangan ada di README.md.
-- ============================================================================

create extension if not exists "pgcrypto";

-- ============================================================================
-- 1. TABEL
-- ============================================================================

-- Profil pengguna (terhubung ke Supabase Auth). Login memakai email internal
-- username@asrama.local, sehingga di tabel ini cukup disimpan username-nya.
create table if not exists public.profiles (
  id         uuid primary key references auth.users (id) on delete cascade,
  username   text not null unique check (username = lower(username) and username ~ '^[a-z0-9_.\-]{3,32}$'),
  full_name  text not null,
  phone      text not null default '',
  role       text not null default 'anggota' check (role in ('ketua','admin','anggota')),
  -- Keanggotaan asrama TERPISAH dari role: ketua/admin yang tinggal di asrama
  -- tetap is_member=true sehingga ikut tagihan, piket, absen, dan poin.
  is_member  boolean not null default true,
  status     text not null default 'pending' check (status in ('pending','aktif','nonaktif')),
  created_at timestamptz not null default now()
);

create table if not exists public.rules (
  id         uuid primary key default gen_random_uuid(),
  title      text not null,
  category   text not null default '',
  content    text not null,
  sort_order int  not null default 1,
  created_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now()
);

create table if not exists public.violation_types (
  id          uuid primary key default gen_random_uuid(),
  name        text not null unique,
  points      int  not null check (points > 0),
  description text not null default '',
  is_active   boolean not null default true,
  created_at  timestamptz not null default now()
);

-- points & type_name DISALIN (snapshot) saat pelanggaran dicatat, agar riwayat
-- tidak berubah ketika jenis pelanggaran diubah kemudian hari.
create table if not exists public.violations (
  id                uuid primary key default gen_random_uuid(),
  member_id         uuid references public.profiles (id) on delete set null,
  member_name       text not null,
  violation_type_id uuid references public.violation_types (id) on delete set null,
  type_name         text not null,
  points            int  not null,
  violation_date    date not null,
  notes             text not null default '',
  created_by        uuid references public.profiles (id) on delete set null,
  created_at        timestamptz not null default now()
);

create table if not exists public.duties (
  id          uuid primary key default gen_random_uuid(),
  day_of_week int not null check (day_of_week between 1 and 7), -- 1=Senin .. 7=Minggu
  task        text not null,
  member_id   uuid references public.profiles (id) on delete set null,
  created_at  timestamptz not null default now()
);

create table if not exists public.activities (
  id            uuid primary key default gen_random_uuid(),
  name          text not null,
  activity_date date not null,
  description   text not null default '',
  created_by    uuid references public.profiles (id) on delete set null,
  created_at    timestamptz not null default now()
);

create table if not exists public.attendance (
  id               uuid primary key default gen_random_uuid(),
  activity_id      uuid not null references public.activities (id) on delete cascade,
  member_id        uuid not null references public.profiles (id) on delete cascade,
  status           text not null check (status in ('hadir','izin','sakit','alpa')),
  notes            text not null default '',
  photo_url        text,                       -- path di bucket attendance-photos (atau null bila sudah terhapus)
  photo_expires_at timestamptz,                -- foto absen mandiri terhapus otomatis setelah 7 hari
  latitude         double precision,
  longitude        double precision,
  accuracy         double precision,
  method           text not null default 'admin' check (method in ('admin','mandiri')),
  checked_at       timestamptz not null default now(),
  created_by       uuid references public.profiles (id) on delete set null,
  unique (activity_id, member_id)
);

create table if not exists public.bill_types (
  id          uuid primary key default gen_random_uuid(),
  name        text not null unique,            -- hanya 2 jenis: BULOG dan WIFI DLL
  group_name  text not null default '',        -- BULOG: beras; WIFI DLL: gabungan operasional (WIFI/PDAM/listrik/dll)
  description text not null default '',
  is_active   boolean not null default true
);

-- Satu jenis tagihan hanya boleh dibuat sekali per bulan:
-- unique(bill_type_id, period). Selisih pembulatan ke Rp500 dicatat di rounding_surplus (saldo kas).
create table if not exists public.bills (
  id                uuid primary key default gen_random_uuid(),
  bill_type_id      uuid not null references public.bill_types (id) on delete restrict,
  period            text not null check (period ~ '^\d{4}-\d{2}$'),
  total_amount      bigint not null check (total_amount >= 0),
  due_date          date not null,
  per_member_amount bigint not null default 0,
  member_count      int  not null default 0,
  rounding_surplus  bigint not null default 0,
  notes             text not null default '',
  created_by        uuid references public.profiles (id) on delete set null,
  created_at        timestamptz not null default now(),
  unique (bill_type_id, period)
);

create table if not exists public.bill_items (
  id                    uuid primary key default gen_random_uuid(),
  bill_id               uuid not null references public.bills (id) on delete cascade,
  member_id             uuid not null references public.profiles (id) on delete cascade,
  amount                bigint not null check (amount >= 0), -- integer rupiah
  status                text not null default 'belum_bayar'
                        check (status in ('belum_bayar','menunggu','lunas','ditolak','bebas')),
  is_exempt             boolean not null default false,
  exempt_original_amount bigint not null default 0,
  proof_url             text,                  -- path di bucket payment-proofs (bucket privat)
  proof_name            text,
  rejection_reason      text not null default '',
  paid_at               timestamptz,
  verified_at           timestamptz,
  verified_by           uuid references public.profiles (id) on delete set null,
  unique (bill_id, member_id)
);

create table if not exists public.provider_payments (
  id            uuid primary key default gen_random_uuid(),
  bill_id       uuid not null references public.bills (id) on delete cascade,
  payment_date  date not null,
  amount        bigint not null check (amount >= 0),
  receipt_url   text,                          -- path di bucket provider-receipts (privat)
  receipt_name  text,
  notes         text not null default '',
  created_by    uuid references public.profiles (id) on delete set null,
  created_at    timestamptz not null default now()
);

-- Perbaikan mandiri: bila tabel ternyata sudah terlanjur terbentuk dari percobaan
-- sebelumnya tanpa kolom member_id (create table if not exists akan melewatinya),
-- tambahkan kolom yang kurang agar index & policy di bawah tidak gagal
-- (ERROR 42703: column "member_id" does not exist).
alter table public.violations  add column if not exists member_id uuid references public.profiles (id) on delete set null;
alter table public.duties      add column if not exists member_id uuid references public.profiles (id) on delete set null;
alter table public.attendance  add column if not exists member_id uuid references public.profiles (id) on delete cascade;
alter table public.bill_items  add column if not exists member_id uuid references public.profiles (id) on delete cascade;

-- Papan pengumuman: yang aktif tampil sebagai popup saat pengguna masuk web.
create table if not exists public.announcements (
  id         uuid primary key default gen_random_uuid(),
  title      text not null,
  content    text not null,
  is_active  boolean not null default true,
  created_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- QRIS statis per jenis tagihan (satu baris per jenis: BULOG / WIFI DLL).
-- Gambar QR disimpan di bucket privat qris-images; anggota yang login dapat
-- melihat/mengunduhnya untuk membayar, pengurus yang mengelolanya.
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

create index if not exists idx_violations_member   on public.violations (member_id);
create index if not exists idx_duties_day          on public.duties (day_of_week);
create index if not exists idx_attendance_activity on public.attendance (activity_id);
create index if not exists idx_attendance_member   on public.attendance (member_id);
create index if not exists idx_attendance_photo_exp on public.attendance (photo_expires_at) where photo_url is not null;
create index if not exists idx_bill_items_bill     on public.bill_items (bill_id);
create index if not exists idx_bill_items_member   on public.bill_items (member_id);
create index if not exists idx_provider_bill       on public.provider_payments (bill_id);

-- ============================================================================
-- 2. FUNGSI PEMBANTU HAK AKSES
-- ============================================================================
-- Hapus dulu overload lama is_admin(uuid)/is_ketua(uuid) bila ada dari percobaan
-- sebelumnya: dua overload berargumen-default membuat panggilan is_admin()
-- ambigu (ERROR 42725: function public.is_admin() is not unique).
-- CASCADE ikut menghapus policy lama yang bergantung padanya — policy tersebut
-- dibuat ulang seluruhnya pada bagian 3 & 5 berkas ini.
drop function if exists public.is_admin(uuid) cascade;
drop function if exists public.is_ketua(uuid) cascade;

-- Hanya SATU tanda tangan, tanpa argumen, agar tidak pernah ambigu.
create or replace function public.is_admin()
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.profiles p where p.id = auth.uid() and p.role in ('admin','ketua') and p.status = 'aktif')
$$;
create or replace function public.is_ketua()
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.profiles p where p.id = auth.uid() and p.role = 'ketua' and p.status = 'aktif')
$$;

-- Profil 'pending' dibuat otomatis setiap pengguna Auth baru mendaftar mandiri.
create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  insert into public.profiles (id, username, full_name, phone, role, status)
  values (
    new.id,
    coalesce(nullif(new.raw_user_meta_data ->> 'username',''), split_part(new.email, '@', 1)),
    coalesce(nullif(new.raw_user_meta_data ->> 'full_name',''), split_part(new.email, '@', 1)),
    coalesce(new.raw_user_meta_data ->> 'phone', ''),
    'anggota', 'pending'
  )
  on conflict (id) do nothing;
  return new;
end;
$$;
drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- Penjaga perubahan profil: hanya ketua yang boleh mengubah role;
-- hanya pengurus yang boleh mengubah status; username tidak boleh diubah sembarangan.
create or replace function public.guard_profile_update()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  -- Edge Function admin-users berjalan sebagai service_role (sudah diverifikasi
  -- peran pemanggilnya di server) — jangan diblokir penjaga berbasis auth.uid().
  -- Sesi SQL Editor / Table Editor Supabase berjalan sebagai postgres
  -- (session_user, bukan current_user yang di SECURITY DEFINER selalu owner)
  -- agar pemilik proyek bisa menyiapkan Ketua pertama & memeriksa data.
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

-- Penjaga baris tagihan anggota: anggota hanya boleh mengirim bukti
-- (belum_bayar/ditolak → menunggu). Tidak dapat melunaskan sendiri,
-- mengubah nominal, atau mengisi kolom verifikasi.
create or replace function public.guard_bill_item_update()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if auth.role() = 'service_role' then
    return new;
  end if;
  if public.is_admin() then
    return new;
  end if;
  if new.bill_id is distinct from old.bill_id
     or new.member_id is distinct from old.member_id
     or new.amount is distinct from old.amount
     or new.is_exempt is distinct from old.is_exempt
     or new.verified_at is distinct from old.verified_at
     or new.verified_by is distinct from old.verified_by then
    raise exception 'Anggota tidak dapat mengubah nominal / data verifikasi tagihan.';
  end if;
  if new.status is distinct from old.status then
    if not (old.status in ('belum_bayar','ditolak') and new.status = 'menunggu' and new.proof_url is not null) then
      raise exception 'Transisi status tagihan oleh anggota tidak valid.';
    end if;
  end if;
  if new.status not in ('menunggu','belum_bayar','ditolak') and new.status is distinct from old.status then
    raise exception 'Anggota tidak dapat mengubah status tagihan ke nilai ini.';
  end if;
  return new;
end;
$$;
drop trigger if exists trg_guard_bill_item on public.bill_items;
create trigger trg_guard_bill_item
  before update on public.bill_items
  for each row execute function public.guard_bill_item_update();

-- ============================================================================
-- 3. ROW LEVEL SECURITY (hak akses ditegakkan di server)
-- ============================================================================
alter table public.profiles         enable row level security;
alter table public.rules            enable row level security;
alter table public.violation_types  enable row level security;
alter table public.violations       enable row level security;
alter table public.duties           enable row level security;
alter table public.activities       enable row level security;
alter table public.attendance       enable row level security;
alter table public.bill_types       enable row level security;
alter table public.bills            enable row level security;
alter table public.bill_items       enable row level security;
alter table public.provider_payments enable row level security;
alter table public.announcements    enable row level security;
alter table public.qris_settings    enable row level security;

-- Izin akses tabel untuk role authenticated (RLS di bawah yang membatasi barisnya).
-- Tanpa GRANT ini PostgREST menolak dengan "permission denied for table ...".
-- Role anon sengaja TIDAK diberi akses tabel: semua policy ditujukan ke authenticated.
grant usage on schema public to anon, authenticated;
grant select, insert, update, delete on all tables in schema public to authenticated;

-- profiles: milik sendiri, profil aktif terbaca (untuk nama di piket/absen), pengurus semua.
drop policy if exists profiles_select on public.profiles;
create policy profiles_select on public.profiles for select to authenticated
  using (id = auth.uid() or status = 'aktif' or public.is_admin());
drop policy if exists profiles_insert on public.profiles;
create policy profiles_insert on public.profiles for insert to authenticated
  with check (id = auth.uid() or public.is_admin());
drop policy if exists profiles_update on public.profiles;
create policy profiles_update on public.profiles for update to authenticated
  using (id = auth.uid() or public.is_admin())
  with check (id = auth.uid() or public.is_admin());
drop policy if exists profiles_delete on public.profiles;
create policy profiles_delete on public.profiles for delete to authenticated
  using (public.is_admin());

-- rules / violation_types / bill_types: semua anggota membaca, pengurus mengelola.
drop policy if exists rules_select on public.rules;
create policy rules_select on public.rules for select to authenticated using (true);
drop policy if exists rules_write on public.rules;
create policy rules_write on public.rules for all to authenticated
  using (public.is_admin()) with check (public.is_admin());

drop policy if exists vtypes_select on public.violation_types;
create policy vtypes_select on public.violation_types for select to authenticated using (true);
drop policy if exists vtypes_write on public.violation_types;
create policy vtypes_write on public.violation_types for all to authenticated
  using (public.is_admin()) with check (public.is_admin());

drop policy if exists billtypes_select on public.bill_types;
create policy billtypes_select on public.bill_types for select to authenticated using (true);
drop policy if exists billtypes_write on public.bill_types;
create policy billtypes_write on public.bill_types for all to authenticated
  using (public.is_admin()) with check (public.is_admin());

-- violations: anggota hanya miliknya sendiri.
drop policy if exists violations_select on public.violations;
create policy violations_select on public.violations for select to authenticated
  using (public.is_admin() or member_id = auth.uid());
drop policy if exists violations_write on public.violations;
create policy violations_write on public.violations for all to authenticated
  using (public.is_admin()) with check (public.is_admin());

-- duties & activities: jadwal terbaca semua anggota, dikelola pengurus.
drop policy if exists duties_select on public.duties;
create policy duties_select on public.duties for select to authenticated using (true);
drop policy if exists duties_write on public.duties;
create policy duties_write on public.duties for all to authenticated
  using (public.is_admin()) with check (public.is_admin());

drop policy if exists activities_select on public.activities;
create policy activities_select on public.activities for select to authenticated using (true);
drop policy if exists activities_write on public.activities;
create policy activities_write on public.activities for all to authenticated
  using (public.is_admin()) with check (public.is_admin());

-- attendance: anggota hanya miliknya; absen mandiri = insert milik sendiri.
drop policy if exists attendance_select on public.attendance;
create policy attendance_select on public.attendance for select to authenticated
  using (public.is_admin() or member_id = auth.uid());
drop policy if exists attendance_insert on public.attendance;
create policy attendance_insert on public.attendance for insert to authenticated
  with check (public.is_admin() or member_id = auth.uid());
drop policy if exists attendance_update on public.attendance;
create policy attendance_update on public.attendance for update to authenticated
  using (public.is_admin() or member_id = auth.uid())
  with check (public.is_admin() or member_id = auth.uid());
drop policy if exists attendance_delete on public.attendance;
create policy attendance_delete on public.attendance for delete to authenticated
  using (public.is_admin());

-- bills: total tagihan transparan bagi semua anggota; buat/ubah hanya pengurus.
drop policy if exists bills_select on public.bills;
create policy bills_select on public.bills for select to authenticated using (true);
drop policy if exists bills_write on public.bills;
create policy bills_write on public.bills for all to authenticated
  using (public.is_admin()) with check (public.is_admin());

-- bill_items: anggota hanya miliknya (detail orang lain tidak terbaca);
-- rekap total transparan disediakan RPC monthly_recap di bawah.
drop policy if exists bill_items_select on public.bill_items;
create policy bill_items_select on public.bill_items for select to authenticated
  using (public.is_admin() or member_id = auth.uid());
drop policy if exists bill_items_insert on public.bill_items;
create policy bill_items_insert on public.bill_items for insert to authenticated
  with check (public.is_admin());
drop policy if exists bill_items_update on public.bill_items;
create policy bill_items_update on public.bill_items for update to authenticated
  using (public.is_admin() or member_id = auth.uid())
  with check (public.is_admin() or member_id = auth.uid());
drop policy if exists bill_items_delete on public.bill_items;
create policy bill_items_delete on public.bill_items for delete to authenticated
  using (public.is_admin());

-- provider_payments: setoran ke penyedia transparan (termasuk struk), dikelola pengurus.
drop policy if exists provider_select on public.provider_payments;
create policy provider_select on public.provider_payments for select to authenticated using (true);
drop policy if exists provider_write on public.provider_payments;
create policy provider_write on public.provider_payments for all to authenticated
  using (public.is_admin()) with check (public.is_admin());

-- announcements: anggota membaca yang aktif; pengurus mengelola semua.
drop policy if exists announcements_select on public.announcements;
create policy announcements_select on public.announcements for select to authenticated
  using (is_active or public.is_admin());
drop policy if exists announcements_write on public.announcements;
create policy announcements_write on public.announcements for all to authenticated
  using (public.is_admin()) with check (public.is_admin());

-- qris_settings: pengaturan QRIS terbaca semua pengguna login, dikelola pengurus.
drop policy if exists qris_select on public.qris_settings;
create policy qris_select on public.qris_settings for select to authenticated using (true);
drop policy if exists qris_write on public.qris_settings;
create policy qris_write on public.qris_settings for all to authenticated
  using (public.is_admin()) with check (public.is_admin());

-- ============================================================================
-- 4. RPC REKAP TRANSPARAN (agregat saja, tanpa data per orang)
-- ============================================================================
create or replace function public.monthly_recap(p_period text)
returns table (
  total_tagihan   bigint,
  terkumpul       bigint,
  menunggu        bigint,
  belum_bayar     bigint,
  dibebaskan      bigint,
  sudah_disetor   bigint,
  saldo_kas       bigint,
  jumlah_tagihan  bigint
) language sql stable security definer set search_path = public as $$
  with b as (
    select * from public.bills where period = p_period
  ), i as (
    select bi.* from public.bill_items bi join b on b.id = bi.bill_id
  )
  select
    coalesce((select sum(total_amount)   from b), 0),
    coalesce((select sum(amount) from i where status = 'lunas'), 0),
    coalesce((select sum(amount) from i where status = 'menunggu'), 0),
    coalesce((select sum(amount) from i where status in ('belum_bayar','ditolak')), 0),
    coalesce((select sum(amount) from i where status = 'bebas'), 0),
    coalesce((select sum(pp.amount) from public.provider_payments pp join b on b.id = pp.bill_id), 0),
    coalesce((select sum(rounding_surplus) from b), 0),
    coalesce((select count(*) from b), 0);
$$;
grant execute on function public.monthly_recap(text) to authenticated;

-- ============================================================================
-- 5. STORAGE — bucket privat untuk bukti bayar, foto absen, struk setoran
--    Hanya pemilik (folder pertama = auth.uid()) dan pengurus yang dapat
--    membuka. Maksimal 2 MB ditegakkan di aplikasi (validasi berkas).
-- ============================================================================
insert into storage.buckets (id, name, public) values
  ('payment-proofs',    'payment-proofs',    false),
  ('attendance-photos', 'attendance-photos', false),
  ('provider-receipts', 'provider-receipts', false),
  ('qris-images',       'qris-images',       false)
on conflict (id) do update set public = false;

drop policy if exists pp_select on storage.objects;
create policy pp_select on storage.objects for select to authenticated
  using (bucket_id = 'payment-proofs'
         and (((storage.foldername(name))[1]) = auth.uid()::text or public.is_admin()));
drop policy if exists pp_insert on storage.objects;
create policy pp_insert on storage.objects for insert to authenticated
  with check (bucket_id = 'payment-proofs' and ((storage.foldername(name))[1]) = auth.uid()::text);
drop policy if exists pp_update on storage.objects;
create policy pp_update on storage.objects for update to authenticated
  using (bucket_id = 'payment-proofs'
         and (((storage.foldername(name))[1]) = auth.uid()::text or public.is_admin()))
  with check (bucket_id = 'payment-proofs'
         and (((storage.foldername(name))[1]) = auth.uid()::text or public.is_admin()));
drop policy if exists pp_delete on storage.objects;
create policy pp_delete on storage.objects for delete to authenticated
  using (bucket_id = 'payment-proofs'
         and (((storage.foldername(name))[1]) = auth.uid()::text or public.is_admin()));

drop policy if exists ap_select on storage.objects;
create policy ap_select on storage.objects for select to authenticated
  using (bucket_id = 'attendance-photos'
         and (((storage.foldername(name))[1]) = auth.uid()::text or public.is_admin()));
drop policy if exists ap_insert on storage.objects;
create policy ap_insert on storage.objects for insert to authenticated
  with check (bucket_id = 'attendance-photos' and ((storage.foldername(name))[1]) = auth.uid()::text);
drop policy if exists ap_update on storage.objects;
create policy ap_update on storage.objects for update to authenticated
  using (bucket_id = 'attendance-photos'
         and (((storage.foldername(name))[1]) = auth.uid()::text or public.is_admin()))
  with check (bucket_id = 'attendance-photos'
         and (((storage.foldername(name))[1]) = auth.uid()::text or public.is_admin()));
drop policy if exists ap_delete on storage.objects;
create policy ap_delete on storage.objects for delete to authenticated
  using (bucket_id = 'attendance-photos'
         and (((storage.foldername(name))[1]) = auth.uid()::text or public.is_admin()));

drop policy if exists pr_select on storage.objects;
create policy pr_select on storage.objects for select to authenticated
  using (bucket_id = 'provider-receipts');
drop policy if exists pr_insert on storage.objects;
create policy pr_insert on storage.objects for insert to authenticated
  with check (bucket_id = 'provider-receipts' and public.is_admin());
drop policy if exists pr_update on storage.objects;
create policy pr_update on storage.objects for update to authenticated
  using (bucket_id = 'provider-receipts' and public.is_admin())
  with check (bucket_id = 'provider-receipts' and public.is_admin());
drop policy if exists pr_delete on storage.objects;
create policy pr_delete on storage.objects for delete to authenticated
  using (bucket_id = 'provider-receipts' and public.is_admin());

-- qris-images: semua pengguna yang login boleh melihat/mengunduh QRIS;
-- hanya pengurus yang boleh mengunggah/mengganti/menghapus.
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

-- ============================================================================
-- 6. DATA AWAL — jenis tagihan HANYA 2: BULOG dan WIFI DLL.
--    WIFI DLL adalah satu total gabungan (WIFI, PDAM, listrik, dan operasional lain),
--    dimasukkan admin sebagai satu tagihan per bulan — bukan tagihan terpisah-pisah.
-- ============================================================================
insert into public.bill_types (name, group_name, description) values
  ('BULOG',    'Beras / Konsumsi',   'Iuran beras BULOG'),
  ('WIFI DLL', 'Operasional Asrama', 'Gabungan WIFI, PDAM, listrik, dan operasional lain — satu total')
on conflict (name) do update
  set group_name = excluded.group_name, description = excluded.description, is_active = true;

-- Migrasi dari skema lama (bila pernah dibuat 4 jenis): nonaktifkan jenis lama
-- agar aplikasi hanya menawarkan BULOG dan WIFI DLL. Riwayat tagihan lama tetap tersimpan.
update public.bill_types set is_active = false where name in ('PDAM', 'WIFI', 'LISTRIK');

insert into public.violation_types (name, points, description) values
  ('Terlambat pulang melewati jam malam', 10, 'Pulang setelah pukul 22.00 tanpa izin'),
  ('Tidak piket / mangkir piket',         15, 'Tidak melaksanakan piket sesuai jadwal tanpa izin'),
  ('Kamar tidak bersih saat inspeksi',    10, 'Sampah menumpuk / kamar sangat berantakan'),
  ('Tidak mengikuti kegiatan wajib',      20, 'Alpa kegiatan asrama'),
  ('Merokok di area terlarang',           25, 'Merokok di kamar / dalam asrama'),
  ('Membuat gaduh larut malam',           10, 'Kebisingan mengganggu anggota lain')
on conflict (name) do nothing;

-- Pengumuman awal: tampil sebagai popup saat pertama kali pengguna masuk.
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

-- ============================================================================
-- SELESAI. Langkah terakhir: buat Ketua Asrama pertama (lihat README.md),
-- lalu isi supabase-config.js dengan URL & anon key proyek Anda.
-- ============================================================================
