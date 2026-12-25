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
