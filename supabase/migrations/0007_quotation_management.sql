-- QuotePilot Migration 0007: Quotation Management, Items, Snapshots, Atomic Numbering & Status History

-- 1. Atomic per-business per-year quotation number counter
create table if not exists public.business_quotation_counters (
  business_id uuid not null references public.businesses(id) on delete cascade,
  year integer not null check (year >= 2020 and year <= 2100),
  last_number integer not null default 0 check (last_number >= 0),
  primary key (business_id, year)
);

alter table public.business_quotation_counters enable row level security;

drop policy if exists "Members can view quotation counters" on public.business_quotation_counters;
create policy "Members can view quotation counters"
  on public.business_quotation_counters for select
  using (public.is_business_member(business_id));

create or replace function public.next_quotation_number(p_business_id uuid)
returns text
language plpgsql
security definer
set search_path = public
as $$
declare
  v_year integer;
  v_next integer;
begin
  if auth.uid() is null or not public.is_business_member(p_business_id) then
    raise exception 'Unauthorized business access';
  end if;

  v_year := extract(year from timezone('utc', now()))::integer;

  insert into public.business_quotation_counters (business_id, year, last_number)
  values (p_business_id, v_year, 1)
  on conflict (business_id, year)
  do update set last_number = public.business_quotation_counters.last_number + 1
  returning last_number into v_next;

  return 'QP-' || v_year::text || '-' || lpad(v_next::text, 4, '0');
end;
$$;

-- 2. Quotations
create table if not exists public.quotations (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses(id) on delete cascade,
  customer_id uuid not null references public.customers(id) on delete restrict,
  quotation_number text not null,
  quotation_date date not null default current_date,
  valid_until date not null,
  status text not null default 'draft'
    check (status in ('draft', 'sent', 'accepted', 'rejected', 'expired')),
  tax_mode text not null default 'cgst_sgst'
    check (tax_mode in ('cgst_sgst', 'igst')),
  customer_snapshot jsonb not null default '{}'::jsonb,
  business_snapshot jsonb not null default '{}'::jsonb,
  subtotal numeric(14,2) not null default 0 check (subtotal >= 0),
  item_discount_total numeric(14,2) not null default 0 check (item_discount_total >= 0),
  customer_discount_percentage numeric(5,2) not null default 0
    check (customer_discount_percentage >= 0 and customer_discount_percentage <= 100),
  customer_discount_amount numeric(14,2) not null default 0 check (customer_discount_amount >= 0),
  additional_discount numeric(14,2) not null default 0 check (additional_discount >= 0),
  taxable_amount numeric(14,2) not null default 0 check (taxable_amount >= 0),
  cgst_amount numeric(14,2) not null default 0 check (cgst_amount >= 0),
  sgst_amount numeric(14,2) not null default 0 check (sgst_amount >= 0),
  igst_amount numeric(14,2) not null default 0 check (igst_amount >= 0),
  total_tax numeric(14,2) not null default 0 check (total_tax >= 0),
  shipping_charges numeric(14,2) not null default 0 check (shipping_charges >= 0),
  adjustment_amount numeric(14,2) not null default 0,
  grand_total numeric(14,2) not null default 0 check (grand_total >= 0),
  notes text,
  terms_and_conditions text,
  payment_terms_snapshot text,
  place_of_supply text,
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now()),
  unique (business_id, quotation_number),
  constraint chk_quotation_valid_dates check (valid_until >= quotation_date)
);

create index if not exists idx_quotations_business on public.quotations (business_id);
create index if not exists idx_quotations_business_status on public.quotations (business_id, status);
create index if not exists idx_quotations_business_date on public.quotations (business_id, quotation_date desc);
create index if not exists idx_quotations_customer on public.quotations (business_id, customer_id);

drop trigger if exists set_quotations_updated_at on public.quotations;
create trigger set_quotations_updated_at
  before update on public.quotations
  for each row execute function public.handle_updated_at();

create or replace function public.assign_quotation_number_if_empty()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_year integer;
  v_next integer;
begin
  if new.quotation_number is null or trim(new.quotation_number) = '' then
    v_year := extract(year from coalesce(new.quotation_date::timestamptz, timezone('utc', now())))::integer;
    insert into public.business_quotation_counters (business_id, year, last_number)
    values (new.business_id, v_year, 1)
    on conflict (business_id, year)
    do update set last_number = public.business_quotation_counters.last_number + 1
    returning last_number into v_next;

    new.quotation_number := 'QP-' || v_year::text || '-' || lpad(v_next::text, 4, '0');
  end if;
  return new;
end;
$$;

drop trigger if exists trg_assign_quotation_number on public.quotations;
create trigger trg_assign_quotation_number
  before insert on public.quotations
  for each row execute function public.assign_quotation_number_if_empty();

-- 3. Quotation Items (with immutable snapshots)
create table if not exists public.quotation_items (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses(id) on delete cascade,
  quotation_id uuid not null references public.quotations(id) on delete cascade,
  product_id uuid references public.products(id) on delete set null,
  variant_id uuid references public.product_variants(id) on delete set null,
  product_name_snapshot text not null,
  sku_snapshot text not null,
  variant_description_snapshot text,
  unit_snapshot text not null default 'piece',
  quantity integer not null check (quantity >= 1),
  unit_price numeric(14,2) not null check (unit_price >= 0),
  original_unit_price numeric(14,2) not null check (original_unit_price >= 0),
  is_price_overridden boolean not null default false,
  item_discount_percentage numeric(5,2) not null default 0
    check (item_discount_percentage >= 0 and item_discount_percentage <= 100),
  item_discount_amount numeric(14,2) not null default 0 check (item_discount_amount >= 0),
  taxable_amount numeric(14,2) not null default 0 check (taxable_amount >= 0),
  gst_rate numeric(5,2) not null default 18
    check (gst_rate >= 0 and gst_rate <= 100),
  cgst_amount numeric(14,2) not null default 0 check (cgst_amount >= 0),
  sgst_amount numeric(14,2) not null default 0 check (sgst_amount >= 0),
  igst_amount numeric(14,2) not null default 0 check (igst_amount >= 0),
  total_amount numeric(14,2) not null default 0 check (total_amount >= 0),
  specifications_snapshot jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now())
);

create index if not exists idx_quotation_items_business on public.quotation_items (business_id);
create index if not exists idx_quotation_items_quotation on public.quotation_items (quotation_id);

drop trigger if exists set_quotation_items_updated_at on public.quotation_items;
create trigger set_quotation_items_updated_at
  before update on public.quotation_items
  for each row execute function public.handle_updated_at();

-- 4. Quotation Status History
create table if not exists public.quotation_status_history (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses(id) on delete cascade,
  quotation_id uuid not null references public.quotations(id) on delete cascade,
  from_status text,
  to_status text not null check (to_status in ('draft', 'sent', 'accepted', 'rejected', 'expired')),
  note text,
  changed_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default timezone('utc', now())
);

create index if not exists idx_quotation_history_business on public.quotation_status_history (business_id);
create index if not exists idx_quotation_history_quotation on public.quotation_status_history (quotation_id, created_at desc);

-- 5. Enable Row Level Security
alter table public.quotations enable row level security;
alter table public.quotation_items enable row level security;
alter table public.quotation_status_history enable row level security;

-- Quotations RLS
drop policy if exists "Members can view business quotations" on public.quotations;
create policy "Members can view business quotations"
  on public.quotations for select
  using (public.is_business_member(business_id));

drop policy if exists "Members can insert business quotations" on public.quotations;
create policy "Members can insert business quotations"
  on public.quotations for insert
  with check (public.is_business_member(business_id));

drop policy if exists "Members can update business quotations" on public.quotations;
create policy "Members can update business quotations"
  on public.quotations for update
  using (public.is_business_member(business_id))
  with check (public.is_business_member(business_id));

drop policy if exists "Members can delete draft quotations" on public.quotations;
create policy "Members can delete draft quotations"
  on public.quotations for delete
  using (public.is_business_member(business_id) and status = 'draft');

-- Quotation Items RLS
drop policy if exists "Members can view quotation items" on public.quotation_items;
create policy "Members can view quotation items"
  on public.quotation_items for select
  using (public.is_business_member(business_id));

drop policy if exists "Members can insert quotation items" on public.quotation_items;
create policy "Members can insert quotation items"
  on public.quotation_items for insert
  with check (public.is_business_member(business_id));

drop policy if exists "Members can update quotation items" on public.quotation_items;
create policy "Members can update quotation items"
  on public.quotation_items for update
  using (public.is_business_member(business_id))
  with check (public.is_business_member(business_id));

drop policy if exists "Members can delete quotation items" on public.quotation_items;
create policy "Members can delete quotation items"
  on public.quotation_items for delete
  using (public.is_business_member(business_id));

-- Quotation Status History RLS
drop policy if exists "Members can view quotation status history" on public.quotation_status_history;
create policy "Members can view quotation status history"
  on public.quotation_status_history for select
  using (public.is_business_member(business_id));

drop policy if exists "Members can insert quotation status history" on public.quotation_status_history;
create policy "Members can insert quotation status history"
  on public.quotation_status_history for insert
  with check (public.is_business_member(business_id));

-- 6. Explicit Table & Function Grants
grant select, insert, update, delete on table public.quotations to authenticated;
grant select, insert, update, delete on table public.quotation_items to authenticated;
grant select, insert on table public.quotation_status_history to authenticated;
grant select on table public.business_quotation_counters to authenticated;

grant all on table public.quotations to service_role;
grant all on table public.quotation_items to service_role;
grant all on table public.quotation_status_history to service_role;
grant all on table public.business_quotation_counters to service_role;

grant execute on function public.next_quotation_number(uuid) to authenticated, service_role;
