-- QuotePilot Migration 0002: Row Level Security & Atomic Onboarding

-- Enable RLS on all tenant and user tables
alter table public.profiles enable row level security;
alter table public.businesses enable row level security;
alter table public.business_memberships enable row level security;
alter table public.business_settings enable row level security;

-- Helper: Check if current user is an active member of target business
create or replace function public.is_business_member(target_business_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.business_memberships bm
    where bm.business_id = target_business_id
      and bm.user_id = auth.uid()
      and bm.status = 'active'
  );
$$;

-- Helper: Check if current user is an active owner or admin of target business
create or replace function public.is_business_admin(target_business_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.business_memberships bm
    where bm.business_id = target_business_id
      and bm.user_id = auth.uid()
      and bm.status = 'active'
      and bm.role in ('owner', 'admin')
  );
$$;

-- PROFILES policies
drop policy if exists "Users can view own profile" on public.profiles;
create policy "Users can view own profile"
  on public.profiles
  for select
  using (id = auth.uid());

drop policy if exists "Users can update own profile" on public.profiles;
create policy "Users can update own profile"
  on public.profiles
  for update
  using (id = auth.uid())
  with check (id = auth.uid());

-- BUSINESSES policies
drop policy if exists "Members can view their businesses" on public.businesses;
create policy "Members can view their businesses"
  on public.businesses
  for select
  using (public.is_business_member(id));

drop policy if exists "Admins can update their businesses" on public.businesses;
create policy "Admins can update their businesses"
  on public.businesses
  for update
  using (public.is_business_admin(id))
  with check (public.is_business_admin(id));

drop policy if exists "Authenticated users can create businesses" on public.businesses;
create policy "Authenticated users can create businesses"
  on public.businesses
  for insert
  with check (auth.uid() is not null and created_by = auth.uid());

-- BUSINESS MEMBERSHIPS policies
drop policy if exists "Members can view business memberships" on public.business_memberships;
create policy "Members can view business memberships"
  on public.business_memberships
  for select
  using (
    user_id = auth.uid()
    or public.is_business_member(business_id)
  );

drop policy if exists "Admins can manage business memberships" on public.business_memberships;
create policy "Admins can manage business memberships"
  on public.business_memberships
  for all
  using (public.is_business_admin(business_id))
  with check (public.is_business_admin(business_id));

-- BUSINESS SETTINGS policies
drop policy if exists "Members can view business settings" on public.business_settings;
create policy "Members can view business settings"
  on public.business_settings
  for select
  using (public.is_business_member(business_id));

drop policy if exists "Admins can update business settings" on public.business_settings;
create policy "Admins can update business settings"
  on public.business_settings
  for update
  using (public.is_business_admin(business_id))
  with check (public.is_business_admin(business_id));

drop policy if exists "Admins can insert business settings" on public.business_settings;
create policy "Admins can insert business settings"
  on public.business_settings
  for insert
  with check (public.is_business_admin(business_id));

-- Atomic onboarding RPC: creates business, owner membership, default settings, and sets default_business_id
create or replace function public.create_business_workspace(
  p_name text,
  p_industry text,
  p_gstin text default null,
  p_phone text default null,
  p_email text default null,
  p_address text default null,
  p_city text default null,
  p_state text default null,
  p_pincode text default null,
  p_bank_name text default null,
  p_bank_account_number text default null,
  p_bank_ifsc text default null,
  p_bank_branch text default null,
  p_default_gst_rate numeric default 18.00,
  p_default_tax_mode text default 'cgst_sgst'
)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_user_id uuid;
  v_business_id uuid;
begin
  v_user_id := auth.uid();
  if v_user_id is null then
    raise exception 'Authentication required';
  end if;

  insert into public.businesses (
    name,
    industry,
    gstin,
    phone,
    email,
    address,
    city,
    state,
    pincode,
    bank_name,
    bank_account_number,
    bank_ifsc,
    bank_branch,
    created_by
  )
  values (
    trim(p_name),
    p_industry,
    nullif(trim(coalesce(p_gstin, '')), ''),
    nullif(trim(coalesce(p_phone, '')), ''),
    nullif(trim(coalesce(p_email, '')), ''),
    nullif(trim(coalesce(p_address, '')), ''),
    nullif(trim(coalesce(p_city, '')), ''),
    nullif(trim(coalesce(p_state, '')), ''),
    nullif(trim(coalesce(p_pincode, '')), ''),
    nullif(trim(coalesce(p_bank_name, '')), ''),
    nullif(trim(coalesce(p_bank_account_number, '')), ''),
    nullif(trim(coalesce(p_bank_ifsc, '')), ''),
    nullif(trim(coalesce(p_bank_branch, '')), ''),
    v_user_id
  )
  returning id into v_business_id;

  insert into public.business_memberships (business_id, user_id, role, status)
  values (v_business_id, v_user_id, 'owner', 'active');

  insert into public.business_settings (
    business_id,
    default_gst_rate,
    default_tax_mode
  )
  values (
    v_business_id,
    coalesce(p_default_gst_rate, 18.00),
    coalesce(p_default_tax_mode, 'cgst_sgst')
  );

  update public.profiles
  set default_business_id = v_business_id
  where id = v_user_id;

  return v_business_id;
end;
$$;
