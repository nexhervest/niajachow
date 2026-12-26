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
