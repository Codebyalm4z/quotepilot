-- QuotePilot Migration 0001: Multi-tenant Core Schema
-- Tables: profiles, businesses, business_memberships, business_settings

create extension if not exists pgcrypto;

-- Shared updated_at trigger function
create or replace function public.handle_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = timezone('utc', now());
  return new;
end;
$$;

-- 1. Businesses (Tenant root)
create table if not exists public.businesses (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  industry text not null check (industry in ('fashion', 'industrial', 'textile', 'electronics', 'general')),
  gstin text,
  phone text,
  email text,
  address text,
  city text,
  state text,
  pincode text,
  logo_url text,
  bank_name text,
  bank_account_number text,
  bank_ifsc text,
  bank_branch text,
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now())
);

create index if not exists idx_businesses_industry on public.businesses (industry);
create index if not exists idx_businesses_created_by on public.businesses (created_by);

drop trigger if exists set_businesses_updated_at on public.businesses;
create trigger set_businesses_updated_at
  before update on public.businesses
  for each row execute function public.handle_updated_at();

-- 2. User Profiles (1:1 with auth.users)
create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  full_name text,
  email text,
  phone text,
  avatar_url text,
  default_business_id uuid references public.businesses(id) on delete set null,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now())
);

create index if not exists idx_profiles_default_business on public.profiles (default_business_id);

drop trigger if exists set_profiles_updated_at on public.profiles;
create trigger set_profiles_updated_at
  before update on public.profiles
  for each row execute function public.handle_updated_at();

-- 3. Business Memberships (User <-> Business many-to-many with roles)
create table if not exists public.business_memberships (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  role text not null default 'owner' check (role in ('owner', 'admin', 'staff')),
  status text not null default 'active' check (status in ('active', 'invited', 'suspended')),
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now()),
  unique (business_id, user_id)
);

create index if not exists idx_business_memberships_user on public.business_memberships (user_id);
create index if not exists idx_business_memberships_business on public.business_memberships (business_id);

drop trigger if exists set_business_memberships_updated_at on public.business_memberships;
create trigger set_business_memberships_updated_at
  before update on public.business_memberships
  for each row execute function public.handle_updated_at();

-- 4. Business Settings (1:1 with businesses)
create table if not exists public.business_settings (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null unique references public.businesses(id) on delete cascade,
  default_gst_rate numeric(5,2) not null default 18.00 check (default_gst_rate >= 0 and default_gst_rate <= 100),
  default_tax_mode text not null default 'cgst_sgst' check (default_tax_mode in ('cgst_sgst', 'igst')),
  quotation_prefix text not null default 'QT',
  order_prefix text not null default 'ORD',
  quotation_validity_days integer not null default 15 check (quotation_validity_days > 0),
  default_terms text,
  quotation_footer_note text,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now())
);

drop trigger if exists set_business_settings_updated_at on public.business_settings;
create trigger set_business_settings_updated_at
  before update on public.business_settings
  for each row execute function public.handle_updated_at();

-- Auto-create profile when a new user signs up in Supabase Auth
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.profiles (id, full_name, email)
  values (
    new.id,
    coalesce(new.raw_user_meta_data ->> 'full_name', ''),
    new.email
  )
  on conflict (id) do nothing;
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();
