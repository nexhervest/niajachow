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
