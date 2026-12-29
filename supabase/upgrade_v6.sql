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
