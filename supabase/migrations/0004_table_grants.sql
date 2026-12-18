-- QuotePilot Migration 0004: Explicit Schema, Table & Function Grants
-- Ensures authenticated and service_role have PostgreSQL privileges while RLS enforces tenant isolation.

grant usage on schema public to authenticated, service_role;

-- Service role full access (server-side admin operations only)
grant all on table public.profiles to service_role;
grant all on table public.businesses to service_role;
grant all on table public.business_memberships to service_role;
grant all on table public.business_settings to service_role;

-- Authenticated user table privileges (strictly gated by RLS policies)
grant select, update on table public.profiles to authenticated;
grant select, insert, update on table public.businesses to authenticated;
grant select, insert, update, delete on table public.business_memberships to authenticated;
grant select, insert, update on table public.business_settings to authenticated;

-- Function execution grants
grant execute on function public.is_business_member(uuid) to authenticated, service_role;
grant execute on function public.is_business_admin(uuid) to authenticated, service_role;
grant execute on function public.create_business_workspace(
  text, text, text, text, text, text, text, text, text, text, text, text, text, numeric, text
) to authenticated, service_role;
