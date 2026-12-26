-- ===== NiajaChow v5: saved addresses, home banner =====
create table addresses(id uuid primary key default gen_random_uuid(), user_id uuid not null references profiles(id) on delete cascade,
  label text not null, address text not null, lat float8, lng float8, created_at timestamptz default now());
alter table addresses enable row level security;
create policy ad_all on addresses for all using(user_id=auth.uid()) with check(user_id=auth.uid());
grant select, insert, update, delete on addresses to authenticated;
grant all on addresses to service_role;
insert into settings values('banner_title',''),('banner_text','') on conflict (key) do nothing;
