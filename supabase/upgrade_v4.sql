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
