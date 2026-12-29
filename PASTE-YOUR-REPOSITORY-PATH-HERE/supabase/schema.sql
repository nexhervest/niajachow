-- NiajaChow database. Paste into Supabase > SQL Editor > Run (once).
create type role_t as enum ('customer','vendor','rider','admin');

create table profiles(id uuid primary key references auth.users on delete cascade, role role_t not null default 'customer',
  name text not null default '', phone text not null default '', lang text not null default 'en', area text, bike text,
  approved boolean not null default false, created_at timestamptz default now());
create table vendors(id uuid primary key default gen_random_uuid(), owner uuid references profiles(id) on delete cascade,
  shop_name text not null, area text, lat float8 not null default 7.39, lng float8 not null default 3.91,
  is_open boolean not null default true, approved boolean not null default false, created_at timestamptz default now());
create table menu_items(id uuid primary key default gen_random_uuid(), vendor_id uuid not null references vendors(id) on delete cascade,
  name text not null, category text not null default 'Rice', price int not null check(price>0), emoji text default '🍛',
  available boolean not null default true, created_at timestamptz default now());
create table orders(id uuid primary key default gen_random_uuid(), code text unique not null, customer_id uuid references profiles(id),
  vendor_id uuid not null references vendors(id), rider_id uuid references profiles(id), items jsonb not null,
  food_total int not null, delivery_fee int not null, platform_fee int not null, pay_method text not null default 'cash',
  cust_name text, cust_phone text, address text, dest_lat float8, dest_lng float8, distance_km numeric,
  status text not null default 'new' check(status in ('new','accepted','ready','picked','delivered','cancelled')),
  created_at timestamptz default now());
create table rider_locations(rider_id uuid primary key references profiles(id) on delete cascade, lat float8, lng float8, updated_at timestamptz default now());
create table rider_payments(id uuid primary key default gen_random_uuid(), rider_id uuid not null references profiles(id),
  amount int not null, status text not null default 'pending' check(status in ('pending','confirmed')), created_at timestamptz default now());
create table settings(key text primary key, value text not null);
insert into settings values('bank_name','GTBank'),('account_no','0123456789'),('account_name','NiajaChow Ltd'),('whatsapp','2348000000000');

-- helpers
create function is_admin() returns boolean language sql security definer stable set search_path=public as
$$ select coalesce((select role='admin' and approved from profiles where id=auth.uid()),false) $$;
create function me_role() returns text language sql security definer stable set search_path=public as
$$ select role::text from profiles where id=auth.uid() and approved $$;
create function km(a1 float8,o1 float8,a2 float8,o2 float8) returns float8 language sql immutable as
$$ select 12742*asin(sqrt(power(sin(radians(a2-a1)/2),2)+cos(radians(a1))*cos(radians(a2))*power(sin(radians(o2-o1)/2),2))) $$;

-- create profile (and vendor shop) when someone registers
create function handle_new_user() returns trigger language plpgsql security definer set search_path=public as $$
declare m jsonb:=coalesce(new.raw_user_meta_data,'{}'::jsonb); r text:=coalesce(m->>'role','customer');
begin
  if r not in ('customer','vendor','rider') then r:='customer'; end if;
  insert into profiles(id,role,name,phone,lang,area,bike,approved)
  values(new.id,r::role_t,coalesce(m->>'name',''),coalesce(m->>'phone',''),coalesce(m->>'lang','en'),m->>'area',m->>'bike',r='customer');
  if r='vendor' then
    insert into vendors(owner,shop_name,area,lat,lng) values(new.id,coalesce(nullif(m->>'shop',''),m->>'name'),m->>'area',
      coalesce((m->>'lat')::float8,7.39),coalesce((m->>'lng')::float8,3.91));
  end if;
  return new;
end $$;
create trigger on_auth_user_created after insert on auth.users for each row execute function handle_new_user();

-- place an order: price, distance, delivery fee and 15% commission are all calculated HERE (cannot be tampered with)
create function place_order(p_vendor uuid,p_items jsonb,p_name text,p_phone text,p_address text,p_lat float8,p_lng float8,p_pay text)
returns text language plpgsql security definer set search_path=public as $$
declare v vendors; food int; snap jsonb; d float8; fee int; c text;
begin
  select * into v from vendors where id=p_vendor and is_open and approved;
  if not found then raise exception 'This shop is closed right now'; end if;
  if p_pay not in ('cash','transfer') then raise exception 'Bad payment method'; end if;
  select coalesce(sum(m.price*(i->>'qty')::int),0), jsonb_agg(jsonb_build_object('name',m.name,'qty',(i->>'qty')::int,'price',m.price))
    into food, snap from jsonb_array_elements(p_items) i
    join menu_items m on m.id=(i->>'id')::uuid and m.vendor_id=p_vendor and m.available and (i->>'qty')::int between 1 and 50;
  if food<=0 then raise exception 'Basket is empty'; end if;
  d:=km(v.lat,v.lng,p_lat,p_lng)*1.3;
  if d>35 then raise exception 'Too far: we deliver up to 35 km from the shop'; end if;
  fee:=greatest(500,round((300+150*d)/50)::int*50);
  c:='NC-'||(floor(random()*90000)+10000)::int;
  insert into orders(code,customer_id,vendor_id,items,food_total,delivery_fee,platform_fee,pay_method,cust_name,cust_phone,address,dest_lat,dest_lng,distance_km)
  values(c,auth.uid(),p_vendor,snap,food,fee,round(fee*0.15)::int,p_pay,p_name,p_phone,p_address,p_lat,p_lng,round(d::numeric,1));
  return c;
end $$;

-- anyone with the order code can follow the order (no login needed)
create function track_order(p_code text) returns json language sql security definer stable set search_path=public as $$
  select json_build_object('code',o.code,'status',o.status,'total',o.food_total+o.delivery_fee,'food',o.food_total,'fee',o.delivery_fee,
    'pay',o.pay_method,'shop',v.shop_name,'vlat',v.lat,'vlng',v.lng,'dlat',o.dest_lat,'dlng',o.dest_lng,
    'rider',p.name,'rphone',p.phone,'rlat',l.lat,'rlng',l.lng)
  from orders o join vendors v on v.id=o.vendor_id left join profiles p on p.id=o.rider_id left join rider_locations l on l.rider_id=o.rider_id
  where o.code=p_code $$;

-- status changes, with strict rules per role
create function set_status(p_order uuid,p_status text) returns void language plpgsql security definer set search_path=public as $$
declare o orders; me profiles;
begin
  select * into me from profiles where id=auth.uid(); select * into o from orders where id=p_order for update;
  if me.id is null or o.id is null or not me.approved then raise exception 'Not allowed'; end if;
  if me.role='admin' then update orders set status=p_status where id=p_order;
  elsif me.role='vendor' and exists(select 1 from vendors v where v.id=o.vendor_id and v.owner=me.id)
        and ((o.status='new' and p_status in ('accepted','cancelled')) or (o.status='accepted' and p_status='ready')) then
    update orders set status=p_status where id=p_order;
  elsif me.role='rider' and o.status='ready' and o.rider_id is null and p_status='picked' then
    update orders set status='picked', rider_id=me.id where id=p_order;
  elsif me.role='rider' and o.rider_id=me.id and o.status='picked' and p_status='delivered' then
    update orders set status='delivered' where id=p_order;
  else raise exception 'Not allowed'; end if;
end $$;

-- rider wallet: what the rider owes NiajaChow (15% of delivery fees)
create function rider_wallet() returns json language sql security definer stable set search_path=public as $$
  select json_build_object(
   'deliveries',(select count(*) from orders where rider_id=auth.uid() and status='delivered'),
   'fees',(select coalesce(sum(delivery_fee),0) from orders where rider_id=auth.uid() and status='delivered'),
   'commission',(select coalesce(sum(platform_fee),0) from orders where rider_id=auth.uid() and status='delivered'),
   'paid',(select coalesce(sum(amount),0) from rider_payments where rider_id=auth.uid() and status='confirmed'),
   'pending',(select coalesce(sum(amount),0) from rider_payments where rider_id=auth.uid() and status='pending')) $$;
create function report_payment() returns int language plpgsql security definer set search_path=public as $$
declare owed int;
begin
  if me_role()<>'rider' then raise exception 'Not allowed'; end if;
  select coalesce(sum(platform_fee),0)-(select coalesce(sum(amount),0) from rider_payments where rider_id=auth.uid()) into owed
    from orders where rider_id=auth.uid() and status='delivered';
  if owed<=0 then return 0; end if;
  insert into rider_payments(rider_id,amount) values(auth.uid(),owed); return owed;
end $$;

-- admin tools
create function admin_riders() returns table(id uuid,name text,phone text,deliveries bigint,fees bigint,commission bigint,paid bigint,pending bigint)
language plpgsql security definer stable set search_path=public as $$
begin
  if not is_admin() then raise exception 'Not allowed'; end if;
  return query select p.id,p.name,p.phone,
   (select count(*) from orders o where o.rider_id=p.id and o.status='delivered'),
   (select coalesce(sum(o.delivery_fee),0) from orders o where o.rider_id=p.id and o.status='delivered')::bigint,
   (select coalesce(sum(o.platform_fee),0) from orders o where o.rider_id=p.id and o.status='delivered')::bigint,
   (select coalesce(sum(x.amount),0) from rider_payments x where x.rider_id=p.id and x.status='confirmed')::bigint,
   (select coalesce(sum(x.amount),0) from rider_payments x where x.rider_id=p.id and x.status='pending')::bigint
  from profiles p where p.role='rider' and p.approved;
end $$;
create function approve_user(p_id uuid) returns void language plpgsql security definer set search_path=public as $$
begin if not is_admin() then raise exception 'Not allowed'; end if;
  update profiles set approved=true where id=p_id; update vendors set approved=true where owner=p_id; end $$;
create function confirm_payment(p_id uuid) returns void language plpgsql security definer set search_path=public as $$
begin if not is_admin() then raise exception 'Not allowed'; end if; update rider_payments set status='confirmed' where id=p_id; end $$;

-- row level security
alter table profiles enable row level security; alter table vendors enable row level security; alter table menu_items enable row level security;
alter table orders enable row level security; alter table rider_locations enable row level security; alter table rider_payments enable row level security; alter table settings enable row level security;
create policy p_sel on profiles for select using(id=auth.uid() or is_admin());
create policy p_upd on profiles for update using(id=auth.uid()) with check(id=auth.uid());
create policy v_sel on vendors for select using(approved or owner=auth.uid() or is_admin());
create policy v_upd on vendors for update using(owner=auth.uid() or is_admin());
create policy m_sel on menu_items for select using(exists(select 1 from vendors v where v.id=vendor_id and (v.approved or v.owner=auth.uid())) or is_admin());
create policy m_all on menu_items for all using(is_admin() or exists(select 1 from vendors v where v.id=vendor_id and v.owner=auth.uid() and v.approved))
  with check(is_admin() or exists(select 1 from vendors v where v.id=vendor_id and v.owner=auth.uid() and v.approved));
create policy o_sel on orders for select using(is_admin() or customer_id=auth.uid() or rider_id=auth.uid()
  or (status='ready' and rider_id is null and me_role()='rider') or exists(select 1 from vendors v where v.id=vendor_id and v.owner=auth.uid()));
create policy l_all on rider_locations for all using(rider_id=auth.uid() or is_admin()) with check(rider_id=auth.uid());
create policy r_sel on rider_payments for select using(rider_id=auth.uid() or is_admin());
create policy s_sel on settings for select using(true);
create policy s_all on settings for all using(is_admin()) with check(is_admin());
revoke update on profiles from authenticated, anon; grant update(name,phone,lang,area) on profiles to authenticated;
revoke update on vendors from authenticated, anon; grant update(is_open,lat,lng,shop_name,area) on vendors to authenticated;
revoke insert,update,delete on orders from authenticated, anon;
-- ===== NiajaChow v2 (run AFTER schema v1; already included at the bottom of schema.sql) =====
alter table profiles add column if not exists is_super boolean not null default false;
alter table vendors add column if not exists kind text not null default 'kitchen' check (kind in ('kitchen','bakery','grocery'));
alter table vendors add column if not exists bank_name text;
alter table vendors add column if not exists account_no text;
alter table vendors add column if not exists account_name text;
insert into settings values('cash_limit','20000'),('nin_fee','300') on conflict (key) do nothing;

create table rider_kyc(rider_id uuid primary key references profiles(id) on delete cascade, legal_name text not null,
  nin text not null check(nin ~ '^\d{11}$'), plate text not null, guarantor_name text not null, guarantor_phone text not null,
  consent boolean not null check(consent), status text not null default 'submitted' check(status in ('submitted','approved','rejected')),
  note text, nin_fee int not null default 300, created_at timestamptz default now());
create table vendor_payouts(id uuid primary key default gen_random_uuid(), vendor_id uuid not null references vendors(id),
  amount int not null check(amount>0), created_at timestamptz default now());
create table audit_log(id bigserial primary key, actor uuid, action text not null, target text, created_at timestamptz default now());
create table recovery(user_id uuid primary key references auth.users on delete cascade, code_hash text not null, tries int not null default 0, tries_at timestamptz default now());
create table ratings(order_id uuid primary key references orders(id) on delete cascade, vendor_id uuid not null references vendors(id), rider_id uuid references profiles(id),
  vendor_stars int check(vendor_stars between 1 and 5), rider_stars int check(rider_stars between 1 and 5), comment text check(length(comment)<=300), created_at timestamptz default now());
create table feedback(id uuid primary key default gen_random_uuid(), name text, phone text, message text not null check(length(message) between 3 and 1000), created_at timestamptz default now());
alter table rider_kyc enable row level security; alter table vendor_payouts enable row level security; alter table audit_log enable row level security;
alter table recovery enable row level security; alter table ratings enable row level security; alter table feedback enable row level security;

-- super admin = admin flag + passed authenticator-app (2-step) check
create or replace function is_super() returns boolean language sql security definer stable set search_path=public as
$$ select coalesce((select is_super and role='admin' and approved from profiles where id=auth.uid()),false) and coalesce(auth.jwt()->>'aal','')='aal2' $$;
create function audit(p_action text,p_target text) returns void language sql security definer set search_path=public as
$$ insert into audit_log(actor,action,target) values(auth.uid(),p_action,p_target) $$;
revoke execute on function audit(text,text) from public, anon, authenticated;

-- what a rider holds for the company = food money + 15% commission (+ NIN fee after first trip) - confirmed payments
create function rider_owed(p uuid) returns int language sql security definer stable set search_path=public as $$
 select (coalesce((select sum(food_total+platform_fee) from orders where rider_id=p and status='delivered'),0)
  + case when exists(select 1 from orders where rider_id=p and status='delivered') then coalesce((select nin_fee from rider_kyc where rider_id=p and status='approved'),0) else 0 end
  - coalesce((select sum(amount) from rider_payments where rider_id=p and status='confirmed'),0))::int $$;
revoke execute on function rider_owed(uuid) from public, anon, authenticated;

create function submit_kyc(p_name text,p_nin text,p_plate text,p_gname text,p_gphone text,p_consent boolean) returns void language plpgsql security definer set search_path=public as $$
begin
  if (select role::text from profiles where id=auth.uid()) is distinct from 'rider' then raise exception 'Not allowed'; end if;
  if p_nin !~ '^\d{11}$' then raise exception 'NIN must be 11 numbers'; end if;
  if length(trim(p_name))<4 or length(trim(p_plate))<4 or length(trim(p_gname))<2 or p_gphone !~ '^0[789][01]\d{8}$' then raise exception 'Please fill every box correctly'; end if;
  if not p_consent then raise exception 'Please tick the consent box'; end if;
  insert into rider_kyc(rider_id,legal_name,nin,plate,guarantor_name,guarantor_phone,consent,nin_fee)
  values(auth.uid(),trim(p_name),p_nin,upper(trim(p_plate)),trim(p_gname),p_gphone,true,coalesce((select value::int from settings where key='nin_fee'),300))
  on conflict (rider_id) do update set legal_name=excluded.legal_name,nin=excluded.nin,plate=excluded.plate,guarantor_name=excluded.guarantor_name,
    guarantor_phone=excluded.guarantor_phone,consent=true,status='submitted',note=null where rider_kyc.status<>'approved';
end $$;
create function review_kyc(p_id uuid,p_ok boolean,p_note text) returns void language plpgsql security definer set search_path=public as $$
begin
  if not is_super() then raise exception 'Super admin only (2-step login required)'; end if;
  update rider_kyc set status=case when p_ok then 'approved' else 'rejected' end, note=p_note where rider_id=p_id;
  update profiles set approved=p_ok where id=p_id;
  perform audit(case when p_ok then 'kyc_approved' else 'kyc_rejected' end,p_id::text);
end $$;

create or replace function approve_user(p_id uuid) returns void language plpgsql security definer set search_path=public as $$
begin if not is_admin() then raise exception 'Not allowed'; end if;
  update profiles set approved=true where id=p_id and role<>'rider'; update vendors set approved=true where owner=p_id;
  perform audit('approve_user',p_id::text); end $$;
create or replace function confirm_payment(p_id uuid) returns void language plpgsql security definer set search_path=public as $$
begin if not is_admin() then raise exception 'Not allowed'; end if; update rider_payments set status='confirmed' where id=p_id; perform audit('confirm_payment',p_id::text); end $$;

create or replace function set_status(p_order uuid,p_status text) returns void language plpgsql security definer set search_path=public as $$
declare o orders; me profiles;
begin
  select * into me from profiles where id=auth.uid(); select * into o from orders where id=p_order for update;
  if me.id is null or o.id is null or not me.approved then raise exception 'Not allowed'; end if;
  if me.role='admin' then update orders set status=p_status where id=p_order;
  elsif me.role='vendor' and exists(select 1 from vendors v where v.id=o.vendor_id and v.owner=me.id)
        and ((o.status='new' and p_status in ('accepted','cancelled')) or (o.status='accepted' and p_status='ready')) then
    update orders set status=p_status where id=p_order;
  elsif me.role='rider' and o.status='ready' and o.rider_id is null and p_status='picked' then
    if rider_owed(me.id) >= coalesce((select value::int from settings where key='cash_limit'),20000) then
      raise exception 'You have reached your cash limit. Please pay what you owe and wait for admin to confirm.'; end if;
    update orders set status='picked', rider_id=me.id where id=p_order;
  elsif me.role='rider' and o.rider_id=me.id and o.status='picked' and p_status='delivered' then
    update orders set status='delivered' where id=p_order;
  else raise exception 'Not allowed'; end if;
end $$;

create or replace function rider_wallet() returns json language sql security definer stable set search_path=public as $$
  select json_build_object(
   'deliveries',(select count(*) from orders where rider_id=auth.uid() and status='delivered'),
   'fees',(select coalesce(sum(delivery_fee),0) from orders where rider_id=auth.uid() and status='delivered'),
   'keep',(select coalesce(sum(delivery_fee-platform_fee),0) from orders where rider_id=auth.uid() and status='delivered'),
   'owed',rider_owed(auth.uid()),
   'pending',(select coalesce(sum(amount),0) from rider_payments where rider_id=auth.uid() and status='pending'),
   'limit',coalesce((select value::int from settings where key='cash_limit'),20000)) $$;
create or replace function report_payment() returns int language plpgsql security definer set search_path=public as $$
declare owed int;
begin
  if me_role()<>'rider' then raise exception 'Not allowed'; end if;
  owed:=rider_owed(auth.uid())-(select coalesce(sum(amount),0) from rider_payments where rider_id=auth.uid() and status='pending');
  if owed<=0 then return 0; end if;
  insert into rider_payments(rider_id,amount) values(auth.uid(),owed); return owed;
end $$;
drop function admin_riders();
create function admin_riders() returns table(id uuid,name text,phone text,deliveries bigint,fees bigint,commission bigint,owed int,pending bigint,rating numeric)
language plpgsql security definer stable set search_path=public as $$
begin
  if not is_admin() then raise exception 'Not allowed'; end if;
  return query select p.id,p.name,p.phone,
   (select count(*) from orders o where o.rider_id=p.id and o.status='delivered'),
   (select coalesce(sum(o.delivery_fee),0) from orders o where o.rider_id=p.id and o.status='delivered')::bigint,
   (select coalesce(sum(o.platform_fee),0) from orders o where o.rider_id=p.id and o.status='delivered')::bigint,
   rider_owed(p.id),
   (select coalesce(sum(x.amount),0) from rider_payments x where x.rider_id=p.id and x.status='pending')::bigint,
   (select round(avg(r.rider_stars),1) from ratings r where r.rider_id=p.id)
  from profiles p where p.role='rider' and p.approved;
end $$;

-- vendors get paid from the company for delivered orders (food money only; vendors are free)
create function admin_vendors() returns table(id uuid,shop_name text,phone text,bank_name text,account_no text,account_name text,earned bigint,paid bigint)
language plpgsql security definer stable set search_path=public as $$
begin
  if not is_admin() then raise exception 'Not allowed'; end if;
  return query select v.id,v.shop_name,p.phone,v.bank_name,v.account_no,v.account_name,
   (select coalesce(sum(o.food_total),0) from orders o where o.vendor_id=v.id and o.status='delivered')::bigint,
   (select coalesce(sum(x.amount),0) from vendor_payouts x where x.vendor_id=v.id)::bigint
  from vendors v left join profiles p on p.id=v.owner where v.approved;
end $$;
create function pay_vendor(p_vendor uuid,p_amount int) returns void language plpgsql security definer set search_path=public as $$
begin if not is_admin() then raise exception 'Not allowed'; end if;
  insert into vendor_payouts(vendor_id,amount) values(p_vendor,p_amount); perform audit('pay_vendor',p_vendor::text||':'||p_amount); end $$;
create function vendor_wallet() returns json language sql security definer stable set search_path=public as $$
  select json_build_object('bank_name',v.bank_name,'account_no',v.account_no,'account_name',v.account_name,
   'earned',(select coalesce(sum(o.food_total),0) from orders o where o.vendor_id=v.id and o.status='delivered'),
   'paid',(select coalesce(sum(x.amount),0) from vendor_payouts x where x.vendor_id=v.id))
  from vendors v where v.owner=auth.uid() limit 1 $$;
-- bank details must never be public: hide them from the open API
revoke select on vendors from anon, authenticated;
grant select(id,owner,shop_name,area,lat,lng,is_open,approved,kind,created_at) on vendors to anon, authenticated;
grant update(bank_name,account_no,account_name) on vendors to authenticated;

create function rate_order(p_code text,p_vs int,p_rs int,p_comment text) returns void language plpgsql security definer set search_path=public as $$
declare o orders;
begin
  select * into o from orders where code=p_code and status='delivered';
  if not found then raise exception 'You can rate after delivery'; end if;
  insert into ratings(order_id,vendor_id,rider_id,vendor_stars,rider_stars,comment) values(o.id,o.vendor_id,o.rider_id,p_vs,p_rs,left(p_comment,300)) on conflict (order_id) do nothing;
end $$;
create function kitchens() returns table(id uuid,shop_name text,area text,kind text,is_open boolean,lat float8,lng float8,rating numeric,reviews bigint,items bigint)
language sql security definer stable set search_path=public as $$
  select v.id,v.shop_name,v.area,v.kind,v.is_open,v.lat,v.lng,(select round(avg(r.vendor_stars),1) from ratings r where r.vendor_id=v.id),
   (select count(*) from ratings r where r.vendor_id=v.id),(select count(*) from menu_items m where m.vendor_id=v.id and m.available) from vendors v where v.approved $$;

create or replace function handle_new_user() returns trigger language plpgsql security definer set search_path=public as $$
declare m jsonb:=coalesce(new.raw_user_meta_data,'{}'::jsonb); r text:=coalesce(m->>'role','customer');
begin
  if r not in ('customer','vendor','rider') then r:='customer'; end if;
  insert into profiles(id,role,name,phone,lang,area,approved) values(new.id,r::role_t,coalesce(m->>'name',''),coalesce(m->>'phone',''),coalesce(m->>'lang','en'),m->>'area',r='customer');
  if r='vendor' then
    insert into vendors(owner,shop_name,area,lat,lng,kind) values(new.id,coalesce(nullif(m->>'shop',''),m->>'name'),m->>'area',
      coalesce((m->>'lat')::float8,7.39),coalesce((m->>'lng')::float8,3.91),case when m->>'kind'='bakery' then 'bakery' else 'kitchen' end);
  end if;
  return new;
end $$;

create policy k_sel on rider_kyc for select using(rider_id=auth.uid() or is_super());
create policy vp_sel on vendor_payouts for select using(is_admin() or exists(select 1 from vendors v where v.id=vendor_id and v.owner=auth.uid()));
create policy a_sel on audit_log for select using(is_super());
create policy rt_sel on ratings for select using(is_admin());
create policy f_ins on feedback for insert with check(true);
create policy f_sel on feedback for select using(is_admin());
drop policy s_all on settings;
create policy s_all on settings for all using(is_super()) with check(is_super());
revoke all on recovery from anon, authenticated;
-- Explicit permissions for the app (newer Supabase projects do not grant these automatically). Safe to run more than once.
grant usage on schema public to anon, authenticated, service_role;
grant select on profiles, rider_kyc, vendor_payouts, ratings, feedback, settings, menu_items, orders, rider_locations, rider_payments, audit_log to authenticated;
grant select on menu_items, settings to anon;
grant insert on feedback to anon, authenticated;
grant insert, update, delete on menu_items to authenticated;
grant insert, update, delete on rider_locations to authenticated;
grant insert, update, delete on settings to authenticated;
grant execute on all functions in schema public to anon, authenticated, service_role;
revoke execute on function audit(text,text) from public, anon, authenticated;
revoke execute on function rider_owed(uuid) from public, anon, authenticated;
grant all on all tables in schema public to service_role;
grant all on all sequences in schema public to service_role;

-- ===== NiajaChow v3: cities, reports, trending, kitchen profiles, Spooned =====
create table cities(id uuid primary key default gen_random_uuid(), name text not null, state text not null, lat float8 not null, lng float8 not null,
  active boolean not null default true, created_at timestamptz default now(), unique(name,state));
create table areas(id uuid primary key default gen_random_uuid(), city_id uuid not null references cities(id) on delete cascade, name text not null, lat float8 not null, lng float8 not null, unique(city_id,name));
alter table cities enable row level security; alter table areas enable row level security;
create policy c_sel on cities for select using(active or is_admin());
create policy c_all on cities for all using(is_super()) with check(is_super());
create policy ar_sel on areas for select using(true);
create policy ar_all on areas for all using(is_super()) with check(is_super());
insert into cities(name,state,lat,lng) values('Ibadan','Oyo',7.39,3.91);
insert into areas(city_id,name,lat,lng) select (select id from cities where name='Ibadan'),a.n,a.la,a.lo from (values
 ('Bodija',7.43,3.915),
 ('UI / Agbowo',7.444,3.9),
 ('Sango',7.42,3.907),
 ('Samonda',7.433,3.9),
 ('Ojoo',7.46,3.905),
 ('Sasa',7.435,3.937),
 ('Akobo',7.423,3.958),
 ('Idi-Ape',7.425,3.942),
 ('Jericho',7.414,3.894),
 ('Mokola',7.4,3.895),
 ('Agodi',7.401,3.906),
 ('Agodi Gate',7.399,3.912),
 ('Oke Ado',7.384,3.896),
 ('Dugbe',7.391,3.887),
 ('Iyaganku',7.393,3.885),
 ('Eleyele',7.405,3.86),
 ('Basorun',7.42,3.865),
 ('Ajibode',7.455,3.88),
 ('Mapo / Oja Oba',7.386,3.906),
 ('Oje',7.391,3.916),
 ('Beere',7.379,3.924),
 ('Total Garden',7.393,3.91),
 ('Dandaru',7.395,3.919),
 ('Ring Road',7.366,3.877),
 ('Molete',7.364,3.893),
 ('Challenge',7.347,3.879),
 ('Iyana Church',7.352,3.865),
 ('Oluyole',7.338,3.87),
 ('Apata',7.33,3.88),
 ('Iwo Road',7.402,3.945),
 ('Egbeda',7.391,3.978),
 ('Ologuneru',7.355,3.835),
 ('Moniya',7.505,3.946)) as a(n,la,lo);
alter table vendors add column if not exists city_id uuid references cities(id);
alter table profiles add column if not exists city_id uuid references cities(id);
alter table profiles add column if not exists suspended boolean not null default false;
update vendors set city_id=(select id from cities where name='Ibadan') where city_id is null;
update profiles set city_id=(select id from cities where name='Ibadan') where city_id is null;
update menu_items set category='Spooned' where category='Rice';

create table reports(id uuid primary key default gen_random_uuid(), order_code text not null,
  reporter_role text not null check(reporter_role in ('customer','rider','vendor')), reporter_id uuid,
  target_role text not null check(target_role in ('customer','rider','vendor')), target_id uuid, target_name text, target_phone text,
  reason text not null, note text not null check(length(note) between 10 and 1000),
  status text not null default 'open' check(status in ('open','resolved')), admin_note text, created_at timestamptz default now());
create table customer_flags(phone text primary key, cod_blocked boolean not null default true, note text, created_at timestamptz default now());
alter table reports enable row level security; alter table customer_flags enable row level security;
create policy rp_sel on reports for select using(is_admin() or reporter_id=auth.uid());
create policy cf_sel on customer_flags for select using(is_admin());

create function report_issue(p_code text,p_target text,p_reason text,p_note text) returns void language plpgsql security definer set search_path=public as $$
declare o orders; me profiles; rr text; tn text; tp text; tid uuid; vo uuid;
begin
  if length(trim(coalesce(p_note,'')))<10 then raise exception 'Please write a short note (at least 10 letters) so we understand what happened'; end if;
  select * into o from orders where code=p_code; if not found then raise exception 'Order not found'; end if;
  select * into me from profiles where id=auth.uid();
  select owner into vo from vendors where id=o.vendor_id;
  if me.id is not null and me.role='rider' and o.rider_id=me.id then rr:='rider';
  elsif me.id is not null and vo=me.id then rr:='vendor';
  else rr:='customer'; end if;
  if p_target not in ('customer','rider','vendor') or p_target=rr then raise exception 'Invalid report'; end if;
  if p_target='customer' then tn:=o.cust_name; tp:=o.cust_phone;
  elsif p_target='rider' then
    select id,name,phone into tid,tn,tp from profiles where id=o.rider_id;
    if tid is null then raise exception 'No rider on this order yet'; end if;
  else tid:=vo; select shop_name into tn from vendors where id=o.vendor_id; select phone into tp from profiles where id=vo; end if;
  if (select count(*) from reports where order_code=p_code and reporter_role=rr and created_at>now()-interval '1 day')>=3 then raise exception 'Too many reports on this order today'; end if;
  insert into reports(order_code,reporter_role,reporter_id,target_role,target_id,target_name,target_phone,reason,note)
  values(p_code,rr,auth.uid(),p_target,tid,tn,tp,left(p_reason,60),trim(p_note));
end $$;
create function resolve_report(p_id uuid,p_note text) returns void language plpgsql security definer set search_path=public as $$
begin if not is_admin() then raise exception 'Not allowed'; end if; update reports set status='resolved',admin_note=p_note where id=p_id; perform audit('resolve_report',p_id::text); end $$;
create function block_cod(p_phone text,p_block boolean,p_note text) returns void language plpgsql security definer set search_path=public as $$
begin if not is_admin() then raise exception 'Not allowed'; end if;
  insert into customer_flags(phone,cod_blocked,note) values(p_phone,p_block,left(p_note,300)) on conflict (phone) do update set cod_blocked=p_block,note=left(p_note,300);
  perform audit(case when p_block then 'cod_blocked' else 'cod_unblocked' end,p_phone); end $$;
create function set_suspended(p_id uuid,p_susp boolean) returns void language plpgsql security definer set search_path=public as $$
begin if not is_admin() then raise exception 'Not allowed'; end if;
  if not p_susp and (select role::text from profiles where id=p_id)='rider' and not exists(select 1 from rider_kyc where rider_id=p_id and status='approved') then raise exception 'Rider has no approved verification'; end if;
  update profiles set approved=not p_susp, suspended=p_susp where id=p_id and role in ('rider','vendor');
  update vendors set approved=not p_susp where owner=p_id;
  perform audit(case when p_susp then 'suspend' else 'reinstate' end,p_id::text); end $$;

create or replace function place_order(p_vendor uuid,p_items jsonb,p_name text,p_phone text,p_address text,p_lat float8,p_lng float8,p_pay text)
returns text language plpgsql security definer set search_path=public as $$
declare v vendors; food int; snap jsonb; d float8; fee int; c text;
begin
  if exists(select 1 from customer_flags where phone=p_phone and cod_blocked) then raise exception 'Pay-on-delivery is turned off for this phone number. Please contact customer care: 09013561433'; end if;
  select * into v from vendors where id=p_vendor and is_open and approved;
  if not found then raise exception 'This shop is closed right now'; end if;
  if p_pay not in ('cash','transfer') then raise exception 'Bad payment method'; end if;
  select coalesce(sum(m.price*(i->>'qty')::int),0), jsonb_agg(jsonb_build_object('name',m.name,'qty',(i->>'qty')::int,'price',m.price))
    into food, snap from jsonb_array_elements(p_items) i
    join menu_items m on m.id=(i->>'id')::uuid and m.vendor_id=p_vendor and m.available and (i->>'qty')::int between 1 and 50;
  if food<=0 then raise exception 'Basket is empty'; end if;
  d:=km(v.lat,v.lng,p_lat,p_lng)*1.3;
  if d>35 then raise exception 'Too far: we deliver up to 35 km from the shop'; end if;
  fee:=greatest(500,round((300+150*d)/50)::int*50);
  c:='NC-'||(floor(random()*90000)+10000)::int;
  insert into orders(code,customer_id,vendor_id,items,food_total,delivery_fee,platform_fee,pay_method,cust_name,cust_phone,address,dest_lat,dest_lng,distance_km)
  values(c,auth.uid(),p_vendor,snap,food,fee,round(fee*0.15)::int,p_pay,p_name,p_phone,p_address,p_lat,p_lng,round(d::numeric,1));
  return c;
end $$;

create or replace function handle_new_user() returns trigger language plpgsql security definer set search_path=public as $$
declare m jsonb:=coalesce(new.raw_user_meta_data,'{}'::jsonb); r text:=coalesce(m->>'role','customer'); cid uuid;
begin
  if r not in ('customer','vendor','rider') then r:='customer'; end if;
  cid:=coalesce((select id from cities where id::text=m->>'city' and active),(select id from cities order by created_at limit 1));
  insert into profiles(id,role,name,phone,lang,area,approved,city_id) values(new.id,r::role_t,coalesce(m->>'name',''),coalesce(m->>'phone',''),coalesce(m->>'lang','en'),m->>'area',r='customer',cid);
  if r='vendor' then
    insert into vendors(owner,shop_name,area,lat,lng,kind,city_id) values(new.id,coalesce(nullif(m->>'shop',''),m->>'name'),m->>'area',
      coalesce((m->>'lat')::float8,7.39),coalesce((m->>'lng')::float8,3.91),case when m->>'kind'='bakery' then 'bakery' else 'kitchen' end,cid);
  end if;
  return new;
end $$;

drop function kitchens();
create function kitchens() returns table(id uuid,shop_name text,area text,kind text,is_open boolean,lat float8,lng float8,rating numeric,reviews bigint,items bigint,city_id uuid)
language sql security definer stable set search_path=public as $$
  select v.id,v.shop_name,v.area,v.kind,v.is_open,v.lat,v.lng,(select round(avg(r.vendor_stars),1) from ratings r where r.vendor_id=v.id),
   (select count(*) from ratings r where r.vendor_id=v.id),(select count(*) from menu_items m where m.vendor_id=v.id and m.available),v.city_id from vendors v where v.approved $$;
create function kitchen_profile(p_id uuid) returns json language sql security definer stable set search_path=public as $$
  select json_build_object('id',v.id,'shop_name',v.shop_name,'kind',v.kind,'area',v.area,'is_open',v.is_open,'lat',v.lat,'lng',v.lng,'city',c.name,
   'rating',(select round(avg(r.vendor_stars),1) from ratings r where r.vendor_id=v.id),'reviews',(select count(*) from ratings r where r.vendor_id=v.id),
   'orders',(select count(*) from orders o where o.vendor_id=v.id and o.status='delivered'),
   'comments',(select coalesce(json_agg(z),'[]'::json) from (select r.vendor_stars as stars,r.comment,r.created_at from ratings r where r.vendor_id=v.id and coalesce(r.comment,'')<>'' order by r.created_at desc limit 5) z),
   'menu',(select coalesce(json_agg(m order by m.category,m.name),'[]'::json) from (select id,name,category,price,emoji from menu_items where vendor_id=v.id and available) m))
  from vendors v left join cities c on c.id=v.city_id where v.id=p_id and v.approved $$;
create function trending(p_city uuid) returns json language sql security definer stable set search_path=public as $$
  select json_build_object(
   'foods',(select coalesce(json_agg(x),'[]'::json) from (select i->>'name' as name,v.shop_name,v.id as vendor_id,sum((i->>'qty')::int) as n
      from orders o join vendors v on v.id=o.vendor_id, jsonb_array_elements(o.items) i
      where o.created_at>now()-interval '14 days' and o.status<>'cancelled' and (p_city is null or v.city_id=p_city) group by 1,2,3 order by n desc limit 6) x),
   'recent',(select coalesce(json_agg(y),'[]'::json) from (select o.items->0->>'name' as name,v.shop_name,o.created_at
      from orders o join vendors v on v.id=o.vendor_id where o.status<>'cancelled' and (p_city is null or v.city_id=p_city) order by o.created_at desc limit 5) y)) $$;

grant select on cities, areas to anon, authenticated;
grant insert, update, delete on cities, areas to authenticated;
grant select on reports, customer_flags to authenticated;
grant all on cities, areas, reports, customer_flags to service_role;
grant select(city_id) on vendors to anon, authenticated;
grant execute on all functions in schema public to anon, authenticated, service_role;
revoke execute on function audit(text,text) from public, anon, authenticated;
revoke execute on function rider_owed(uuid) from public, anon, authenticated;
-- ===== NiajaChow v4: photos, notifications, analytics =====
insert into storage.buckets(id,name,public) values('photos','photos',true) on conflict (id) do nothing;
create policy ph_read on storage.objects for select using(bucket_id='photos');
create policy ph_ins on storage.objects for insert to authenticated with check(bucket_id='photos' and (storage.foldername(name))[1]=auth.uid()::text);
create policy ph_upd on storage.objects for update to authenticated using(bucket_id='photos' and (storage.foldername(name))[1]=auth.uid()::text);
create policy ph_del on storage.objects for delete to authenticated using(bucket_id='photos' and (storage.foldername(name))[1]=auth.uid()::text);
alter table vendors add column if not exists logo_url text;
alter table vendors add column if not exists cover_url text;
alter table vendors add column if not exists front_url text;
alter table menu_items add column if not exists image_url text;
alter table profiles add column if not exists avatar_url text;
grant select(logo_url,cover_url,front_url) on vendors to anon, authenticated;
grant update(logo_url,cover_url,front_url) on vendors to authenticated;
grant update(avatar_url) on profiles to authenticated;

create table notifications(id uuid primary key default gen_random_uuid(), user_id uuid references profiles(id) on delete cascade,
  role text check(role in ('customer','vendor','rider')), title text not null, body text, created_at timestamptz default now());
alter table notifications enable row level security;
create policy n_sel on notifications for select using(user_id=auth.uid() or (user_id is null and (role is null or role=me_role())));
create function broadcast(p_role text,p_title text,p_body text) returns void language plpgsql security definer set search_path=public as $$
begin if not is_admin() then raise exception 'Not allowed'; end if;
  if length(trim(coalesce(p_title,'')))<2 then raise exception 'Please type a title'; end if;
  insert into notifications(role,title,body) values(nullif(p_role,''),left(trim(p_title),80),left(p_body,300)); perform audit('broadcast',coalesce(nullif(p_role,''),'everyone')); end $$;
create function notify_order() returns trigger language plpgsql security definer set search_path=public as $$
declare vo uuid;
begin
  if tg_op='INSERT' then
    select owner into vo from vendors where id=new.vendor_id;
    if vo is not null then insert into notifications(user_id,title,body) values(vo,'🔔 New order '||new.code,'Open your dashboard to accept it.'); end if;
  else
    if new.status is distinct from old.status and new.customer_id is not null then
      insert into notifications(user_id,title,body) values(new.customer_id,'Order '||new.code,
        case new.status when 'accepted' then 'The kitchen accepted your order.' when 'ready' then 'Your food is ready. A rider is coming.'
          when 'picked' then 'Your rider is on the way!' when 'delivered' then 'Delivered. Enjoy! Please rate your order.'
          when 'cancelled' then 'Sorry, the kitchen could not take your order.' else new.status end);
    end if;
    if new.status='ready' and old.status is distinct from 'ready' then
      insert into notifications(role,title,body) values('rider','🏍️ New delivery job','Order '||new.code||' is ready for pick-up.');
    end if;
  end if;
  return new;
end $$;
create trigger orders_notify after insert or update on orders for each row execute function notify_order();

create or replace function track_order(p_code text) returns json language sql security definer stable set search_path=public as $$
  select json_build_object('code',o.code,'status',o.status,'total',o.food_total+o.delivery_fee,'food',o.food_total,'fee',o.delivery_fee,
    'pay',o.pay_method,'shop',v.shop_name,'vlat',v.lat,'vlng',v.lng,'dlat',o.dest_lat,'dlng',o.dest_lng,
    'rider',p.name,'rphone',p.phone,'rlat',l.lat,'rlng',l.lng,'ravatar',p.avatar_url)
  from orders o join vendors v on v.id=o.vendor_id left join profiles p on p.id=o.rider_id left join rider_locations l on l.rider_id=o.rider_id
  where o.code=p_code $$;
drop function kitchens();
create function kitchens() returns table(id uuid,shop_name text,area text,kind text,is_open boolean,lat float8,lng float8,rating numeric,reviews bigint,items bigint,city_id uuid,logo_url text)
language sql security definer stable set search_path=public as $$
  select v.id,v.shop_name,v.area,v.kind,v.is_open,v.lat,v.lng,(select round(avg(r.vendor_stars),1) from ratings r where r.vendor_id=v.id),
   (select count(*) from ratings r where r.vendor_id=v.id),(select count(*) from menu_items m where m.vendor_id=v.id and m.available),v.city_id,v.logo_url from vendors v where v.approved $$;
create or replace function kitchen_profile(p_id uuid) returns json language sql security definer stable set search_path=public as $$
  select json_build_object('id',v.id,'shop_name',v.shop_name,'kind',v.kind,'area',v.area,'is_open',v.is_open,'lat',v.lat,'lng',v.lng,'city',c.name,
   'logo_url',v.logo_url,'cover_url',v.cover_url,'front_url',v.front_url,
   'rating',(select round(avg(r.vendor_stars),1) from ratings r where r.vendor_id=v.id),'reviews',(select count(*) from ratings r where r.vendor_id=v.id),
   'orders',(select count(*) from orders o where o.vendor_id=v.id and o.status='delivered'),
   'comments',(select coalesce(json_agg(z),'[]'::json) from (select r.vendor_stars as stars,r.comment,r.created_at from ratings r where r.vendor_id=v.id and coalesce(r.comment,'')<>'' order by r.created_at desc limit 5) z),
   'menu',(select coalesce(json_agg(m order by m.category,m.name),'[]'::json) from (select id,name,category,price,emoji,image_url from menu_items where vendor_id=v.id and available) m))
  from vendors v left join cities c on c.id=v.city_id where v.id=p_id and v.approved $$;

create function admin_stats() returns json language sql security definer stable set search_path=public as $$
  select case when not is_admin() then null else json_build_object(
   'days',(select coalesce(json_agg(d order by d.day),'[]'::json) from (select (created_at at time zone 'Africa/Lagos')::date as day,count(*) as orders,
      coalesce(sum(delivery_fee) filter(where status='delivered'),0) as fees,coalesce(sum(platform_fee) filter(where status='delivered'),0) as commission
      from orders where created_at>now()-interval '14 days' group by 1) d),
   'vendors',(select coalesce(json_agg(x),'[]'::json) from (select v.shop_name,count(*) as orders,coalesce(sum(o.food_total) filter(where o.status='delivered'),0) as sales
      from orders o join vendors v on v.id=o.vendor_id group by 1 order by 2 desc limit 5) x),
   'riders',(select coalesce(json_agg(y),'[]'::json) from (select p.name,count(*) as jobs from orders o join profiles p on p.id=o.rider_id where o.status='delivered' group by 1 order by 2 desc limit 5) y)) end $$;

grant select on notifications to authenticated; grant all on notifications to service_role;
grant execute on all functions in schema public to anon, authenticated, service_role;
revoke execute on function audit(text,text) from public, anon, authenticated;
revoke execute on function rider_owed(uuid) from public, anon, authenticated;
-- ===== NiajaChow v5: saved addresses, home banner =====
create table addresses(id uuid primary key default gen_random_uuid(), user_id uuid not null references profiles(id) on delete cascade,
  label text not null, address text not null, lat float8, lng float8, created_at timestamptz default now());
alter table addresses enable row level security;
create policy ad_all on addresses for all using(user_id=auth.uid()) with check(user_id=auth.uid());
grant select, insert, update, delete on addresses to authenticated;
grant all on addresses to service_role;
insert into settings values('banner_title',''),('banner_text','') on conflict (key) do nothing;

-- ===== NiajaChow v6: Street food & grills type, health check =====
alter table vendors drop constraint if exists vendors_kind_check;
alter table vendors add constraint vendors_kind_check check (kind in ('kitchen','bakery','grill','grocery'));
create or replace function handle_new_user() returns trigger language plpgsql security definer set search_path=public as $$
declare m jsonb:=coalesce(new.raw_user_meta_data,'{}'::jsonb); r text:=coalesce(m->>'role','customer'); cid uuid;
begin
  if r not in ('customer','vendor','rider') then r:='customer'; end if;
  cid:=coalesce((select id from cities where id::text=m->>'city' and active),(select id from cities order by created_at limit 1));
  insert into profiles(id,role,name,phone,lang,area,approved,city_id) values(new.id,r::role_t,coalesce(m->>'name',''),coalesce(m->>'phone',''),coalesce(m->>'lang','en'),m->>'area',r='customer',cid);
  if r='vendor' then
    insert into vendors(owner,shop_name,area,lat,lng,kind,city_id) values(new.id,coalesce(nullif(m->>'shop',''),m->>'name'),m->>'area',
      coalesce((m->>'lat')::float8,7.39),coalesce((m->>'lng')::float8,3.91),case when m->>'kind' in ('bakery','grill') then m->>'kind' else 'kitchen' end,cid);
  end if;
  return new;
end $$;
create or replace function health_check() returns json language sql security definer stable set search_path=public as $$
  select json_build_object(
   'missing_tables',(select coalesce(json_agg(x.name),'[]'::json) from unnest(array['profiles','vendors','menu_items','orders','rider_locations','rider_payments','settings','rider_kyc','vendor_payouts','audit_log','recovery','ratings','feedback','cities','areas','reports','customer_flags','notifications','addresses']) as x(name)
      where not exists(select 1 from information_schema.tables t where t.table_schema='public' and t.table_name=x.name)),
   'missing_functions',(select coalesce(json_agg(x.name),'[]'::json) from unnest(array['place_order','track_order','set_status','rider_wallet','report_payment','admin_riders','approve_user','confirm_payment','is_super','submit_kyc','review_kyc','rider_owed','admin_vendors','pay_vendor','vendor_wallet','rate_order','kitchens','kitchen_profile','trending','report_issue','resolve_report','block_cod','set_suspended','broadcast','admin_stats','handle_new_user']) as x(name)
      where not exists(select 1 from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname='public' and p.proname=x.name)),
   'signup_trigger',exists(select 1 from pg_trigger where tgname='on_auth_user_created'),
   'orders_trigger',exists(select 1 from pg_trigger where tgname='orders_notify'),
   'photos_bucket',exists(select 1 from storage.buckets where id='photos'),
   'cities',(select count(*) from cities),'areas',(select count(*) from areas),
   'vendor_kinds',(select pg_get_constraintdef(c.oid) from pg_constraint c where c.conname='vendors_kind_check' limit 1)) $$;
revoke execute on function health_check() from public, anon, authenticated;
grant execute on function health_check() to service_role;
