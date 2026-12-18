-- QuotePilot Migration 0006: Customer Management & Activity History

-- 1. Atomic per-business customer code counter
create table if not exists public.business_customer_counters (
  business_id uuid primary key references public.businesses(id) on delete cascade,
  last_number integer not null default 0 check (last_number >= 0)
);

alter table public.business_customer_counters enable row level security;

drop policy if exists "Members can view customer counters" on public.business_customer_counters;
create policy "Members can view customer counters"
  on public.business_customer_counters for select
  using (public.is_business_member(business_id));

create or replace function public.next_customer_code(p_business_id uuid)
returns text
language plpgsql
security definer
set search_path = public
as $$
declare
  v_next integer;
begin
  if auth.uid() is null or not public.is_business_member(p_business_id) then
    raise exception 'Unauthorized business access';
  end if;

  insert into public.business_customer_counters (business_id, last_number)
  values (p_business_id, 1)
  on conflict (business_id)
  do update set last_number = public.business_customer_counters.last_number + 1
  returning last_number into v_next;

  return 'CUST-' || lpad(v_next::text, 4, '0');
end;
$$;

-- 2. Customers
create table if not exists public.customers (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses(id) on delete cascade,
  customer_type text not null check (customer_type in ('individual', 'business')),
  customer_code text not null,
  company_name text,
  contact_person text,
  first_name text,
  last_name text,
  email text,
  phone text not null,
  alternate_phone text,
  gstin text,
  pan_number text,
  billing_address_line_1 text,
  billing_address_line_2 text,
  billing_city text,
  billing_state text,
  billing_pincode text,
  billing_country text not null default 'India',
  shipping_address_line_1 text,
  shipping_address_line_2 text,
  shipping_city text,
  shipping_state text,
  shipping_pincode text,
  shipping_country text not null default 'India',
  shipping_same_as_billing boolean not null default true,
  customer_discount_percentage numeric(5,2) not null default 0.00
    check (customer_discount_percentage >= 0 and customer_discount_percentage <= 100),
  payment_terms text not null default 'advance'
    check (payment_terms in ('advance', '7_days', '15_days', '30_days', 'custom')),
  custom_payment_days integer,
  notes text,
  status text not null default 'active' check (status in ('active', 'inactive')),
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now()),
  unique (business_id, customer_code),
  constraint chk_custom_payment_days check (
    payment_terms <> 'custom' or (custom_payment_days is not null and custom_payment_days > 0)
  ),
  constraint chk_business_company_name check (
    customer_type <> 'business' or (company_name is not null and length(trim(company_name)) > 0)
  )
);

create index if not exists idx_customers_business on public.customers (business_id);
create index if not exists idx_customers_business_status on public.customers (business_id, status);
create index if not exists idx_customers_business_type on public.customers (business_id, customer_type);
create index if not exists idx_customers_phone on public.customers (business_id, phone);
create index if not exists idx_customers_company on public.customers (business_id, company_name);

drop trigger if exists set_customers_updated_at on public.customers;
create trigger set_customers_updated_at
  before update on public.customers
  for each row execute function public.handle_updated_at();

create or replace function public.assign_customer_code_if_empty()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if new.customer_code is null or trim(new.customer_code) = '' then
    insert into public.business_customer_counters (business_id, last_number)
    values (new.business_id, 1)
    on conflict (business_id)
    do update set last_number = public.business_customer_counters.last_number + 1
    returning ('CUST-' || lpad(last_number::text, 4, '0')) into new.customer_code;
  end if;
  return new;
end;
$$;

drop trigger if exists trg_assign_customer_code on public.customers;
create trigger trg_assign_customer_code
  before insert on public.customers
  for each row execute function public.assign_customer_code_if_empty();

-- 3. Customer Activity History
create table if not exists public.customer_activity (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses(id) on delete cascade,
  customer_id uuid not null references public.customers(id) on delete cascade,
  activity_type text not null,
  description text not null,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default timezone('utc', now())
);

create index if not exists idx_customer_activity_business on public.customer_activity (business_id);
create index if not exists idx_customer_activity_customer on public.customer_activity (customer_id, created_at desc);

-- 4. Enable Row Level Security
alter table public.customers enable row level security;
alter table public.customer_activity enable row level security;

-- Customers RLS
drop policy if exists "Members can view business customers" on public.customers;
create policy "Members can view business customers"
  on public.customers for select
  using (public.is_business_member(business_id));

drop policy if exists "Members can insert business customers" on public.customers;
create policy "Members can insert business customers"
  on public.customers for insert
  with check (public.is_business_member(business_id));

drop policy if exists "Members can update business customers" on public.customers;
create policy "Members can update business customers"
  on public.customers for update
  using (public.is_business_member(business_id))
  with check (public.is_business_member(business_id));

drop policy if exists "Members can delete business customers" on public.customers;
create policy "Members can delete business customers"
  on public.customers for delete
  using (public.is_business_member(business_id));

-- Customer Activity RLS
drop policy if exists "Members can view customer activity" on public.customer_activity;
create policy "Members can view customer activity"
  on public.customer_activity for select
  using (public.is_business_member(business_id));

drop policy if exists "Members can insert customer activity" on public.customer_activity;
create policy "Members can insert customer activity"
  on public.customer_activity for insert
  with check (public.is_business_member(business_id));

-- 5. Explicit Table & Function Grants
grant select, insert, update, delete on table public.customers to authenticated;
grant select, insert on table public.customer_activity to authenticated;
grant select on table public.business_customer_counters to authenticated;

grant all on table public.customers to service_role;
grant all on table public.customer_activity to service_role;
grant all on table public.business_customer_counters to service_role;

grant execute on function public.next_customer_code(uuid) to authenticated, service_role;
