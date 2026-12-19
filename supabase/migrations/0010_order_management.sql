-- QuotePilot Migration 0010: Order Management, Atomic Numbering, Transactional Quotation Conversion & Composite Tenant Integrity

-- 1. Atomic per-business per-year order number counter
create table if not exists public.business_order_counters (
  business_id uuid not null references public.businesses(id) on delete cascade,
  year integer not null check (year >= 2020 and year <= 2100),
  last_number integer not null default 0 check (last_number >= 0),
  primary key (business_id, year)
);

alter table public.business_order_counters enable row level security;

drop policy if exists "Members can view order counters" on public.business_order_counters;
create policy "Members can view order counters"
  on public.business_order_counters for select
  using (public.is_business_member(business_id));

create or replace function public.next_order_number(p_business_id uuid)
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

  insert into public.business_order_counters (business_id, year, last_number)
  values (p_business_id, v_year, 1)
  on conflict (business_id, year)
  do update set last_number = public.business_order_counters.last_number + 1
  returning last_number into v_next;

  return 'ORD-' || v_year::text || '-' || lpad(v_next::text, 4, '0');
end;
$$;

-- 2. Orders
create table if not exists public.orders (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses(id) on delete cascade,
  customer_id uuid not null,
  quotation_id uuid,
  order_number text not null,
  order_date date not null default current_date,
  expected_delivery_date date,
  actual_delivery_date date,
  status text not null default 'pending'
    check (status in ('pending', 'confirmed', 'processing', 'dispatched', 'delivered', 'cancelled')),
  priority text not null default 'normal'
    check (priority in ('normal', 'high', 'urgent')),
  customer_snapshot jsonb not null default '{}'::jsonb,
  business_snapshot jsonb not null default '{}'::jsonb,
  subtotal numeric(14,2) not null default 0 check (subtotal >= 0),
  item_discount_total numeric(14,2) not null default 0 check (item_discount_total >= 0),
  customer_discount_percentage numeric(5,2) not null default 0
    check (customer_discount_percentage >= 0 and customer_discount_percentage <= 100),
  customer_discount_total numeric(14,2) not null default 0 check (customer_discount_total >= 0),
  additional_discount_total numeric(14,2) not null default 0 check (additional_discount_total >= 0),
  shipping_charges numeric(14,2) not null default 0 check (shipping_charges >= 0),
  adjustment_amount numeric(14,2) not null default 0,
  taxable_amount numeric(14,2) not null default 0 check (taxable_amount >= 0),
  cgst_total numeric(14,2) not null default 0 check (cgst_total >= 0),
  sgst_total numeric(14,2) not null default 0 check (sgst_total >= 0),
  igst_total numeric(14,2) not null default 0 check (igst_total >= 0),
  total_tax numeric(14,2) not null default 0 check (total_tax >= 0),
  grand_total numeric(14,2) not null default 0 check (grand_total >= 0),
  tax_mode text not null default 'cgst_sgst'
    check (tax_mode in ('cgst_sgst', 'igst')),
  place_of_supply text,
  payment_terms_snapshot text,
  notes text,
  internal_notes text,
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now()),
  constraint uq_orders_business_id_id unique (business_id, id),
  constraint uq_orders_business_order_number unique (business_id, order_number),
  constraint uq_orders_one_per_quotation unique (business_id, quotation_id),
  constraint fk_orders_business_customer foreign key (business_id, customer_id)
    references public.customers (business_id, id) on delete restrict,
  constraint fk_orders_business_quotation foreign key (business_id, quotation_id)
    references public.quotations (business_id, id) on delete restrict,
  constraint chk_order_delivery_dates check (
    expected_delivery_date is null or expected_delivery_date >= order_date
  )
);

create index if not exists idx_orders_business on public.orders (business_id);
create index if not exists idx_orders_business_status on public.orders (business_id, status);
create index if not exists idx_orders_business_date on public.orders (business_id, order_date desc);
create index if not exists idx_orders_customer on public.orders (business_id, customer_id);

drop trigger if exists set_orders_updated_at on public.orders;
create trigger set_orders_updated_at
  before update on public.orders
  for each row execute function public.handle_updated_at();

create or replace function public.assign_order_number_if_empty()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_year integer;
  v_next integer;
begin
  if new.order_number is null or trim(new.order_number) = '' then
    v_year := extract(year from coalesce(new.order_date::timestamptz, timezone('utc', now())))::integer;
    insert into public.business_order_counters (business_id, year, last_number)
    values (new.business_id, v_year, 1)
    on conflict (business_id, year)
    do update set last_number = public.business_order_counters.last_number + 1
    returning last_number into v_next;

    new.order_number := 'ORD-' || v_year::text || '-' || lpad(v_next::text, 4, '0');
  end if;
  return new;
end;
$$;

drop trigger if exists trg_assign_order_number on public.orders;
create trigger trg_assign_order_number
  before insert on public.orders
  for each row execute function public.assign_order_number_if_empty();

-- 3. Order Items (with composite tenant FKs & immutable snapshots)
create table if not exists public.order_items (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses(id) on delete cascade,
  order_id uuid not null,
  product_id uuid,
  variant_id uuid,
  product_name_snapshot text not null,
  product_sku_snapshot text not null,
  variant_snapshot text,
  unit_snapshot text not null default 'piece',
  specifications_snapshot jsonb not null default '{}'::jsonb,
  quantity integer not null check (quantity >= 1),
  original_unit_price numeric(14,2) not null check (original_unit_price >= 0),
  unit_price numeric(14,2) not null check (unit_price >= 0),
  is_price_overridden boolean not null default false,
  item_discount_percent numeric(5,2) not null default 0
    check (item_discount_percent >= 0 and item_discount_percent <= 100),
  item_discount_amount numeric(14,2) not null default 0 check (item_discount_amount >= 0),
  gst_rate numeric(5,2) not null default 18
    check (gst_rate >= 0 and gst_rate <= 100),
  taxable_amount numeric(14,2) not null default 0 check (taxable_amount >= 0),
  cgst_amount numeric(14,2) not null default 0 check (cgst_amount >= 0),
  sgst_amount numeric(14,2) not null default 0 check (sgst_amount >= 0),
  igst_amount numeric(14,2) not null default 0 check (igst_amount >= 0),
  line_total numeric(14,2) not null default 0 check (line_total >= 0),
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now()),
  constraint fk_order_items_business_order foreign key (business_id, order_id)
    references public.orders (business_id, id) on delete cascade,
  constraint fk_order_items_business_product foreign key (business_id, product_id)
    references public.products (business_id, id) on delete set null (product_id),
  constraint fk_order_items_business_product_variant foreign key (business_id, product_id, variant_id)
    references public.product_variants (business_id, product_id, id) on delete set null (variant_id),
  constraint chk_order_variant_requires_product check (variant_id is null or product_id is not null)
);

create index if not exists idx_order_items_business on public.order_items (business_id);
create index if not exists idx_order_items_order on public.order_items (order_id);

drop trigger if exists set_order_items_updated_at on public.order_items;
create trigger set_order_items_updated_at
  before update on public.order_items
  for each row execute function public.handle_updated_at();

-- Preserve order item snapshots when deleting a product that has variants
create or replace function public.clear_order_item_refs_on_product_delete()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  update public.order_items
  set variant_id = null,
      product_id = null
  where product_id = old.id
    and business_id = old.business_id;
  return old;
end;
$$;

drop trigger if exists trg_clear_order_item_refs_on_product_delete on public.products;
create trigger trg_clear_order_item_refs_on_product_delete
  before delete on public.products
  for each row execute function public.clear_order_item_refs_on_product_delete();

-- 4. Order Status History
create table if not exists public.order_status_history (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses(id) on delete cascade,
  order_id uuid not null,
  from_status text,
  to_status text not null
    check (to_status in ('pending', 'confirmed', 'processing', 'dispatched', 'delivered', 'cancelled')),
  note text,
  changed_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default timezone('utc', now()),
  constraint fk_order_history_business_order foreign key (business_id, order_id)
    references public.orders (business_id, id) on delete cascade
);

create index if not exists idx_order_history_business on public.order_status_history (business_id);
create index if not exists idx_order_history_order on public.order_status_history (order_id, created_at desc);

-- 5. Transactional Quotation -> Order Conversion RPC
create or replace function public.convert_quotation_to_order(
  p_business_id uuid,
  p_quotation_id uuid,
  p_expected_delivery_date date default null,
  p_priority text default 'normal',
  p_notes text default null,
  p_internal_notes text default null
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_user_id uuid;
  v_quote public.quotations%rowtype;
  v_existing_order_id uuid;
  v_order_id uuid;
  v_order_number text;
begin
  v_user_id := auth.uid();
  if v_user_id is null or not public.is_business_member(p_business_id) then
    raise exception 'Unauthorized business access';
  end if;

  if p_priority not in ('normal', 'high', 'urgent') then
    raise exception 'Invalid order priority';
  end if;

  select * into v_quote
  from public.quotations
  where id = p_quotation_id
    and business_id = p_business_id
  for update;

  if not found then
    raise exception 'Quotation not found';
  end if;

  select id into v_existing_order_id
  from public.orders
  where business_id = p_business_id
    and quotation_id = p_quotation_id;

  if v_existing_order_id is not null then
    return jsonb_build_object(
      'order_id', v_existing_order_id,
      'already_existed', true
    );
  end if;

  if v_quote.status <> 'accepted' then
    raise exception 'Only accepted quotations can be converted into orders';
  end if;

  if p_expected_delivery_date is not null and p_expected_delivery_date < current_date then
    raise exception 'Expected delivery date cannot be in the past';
  end if;

  insert into public.orders (
    business_id,
    customer_id,
    quotation_id,
    order_number,
    order_date,
    expected_delivery_date,
    status,
    priority,
    customer_snapshot,
    business_snapshot,
    subtotal,
    item_discount_total,
    customer_discount_percentage,
    customer_discount_total,
    additional_discount_total,
    shipping_charges,
    adjustment_amount,
    taxable_amount,
    cgst_total,
    sgst_total,
    igst_total,
    total_tax,
    grand_total,
    tax_mode,
    place_of_supply,
    payment_terms_snapshot,
    notes,
    internal_notes,
    created_by
  )
  values (
    p_business_id,
    v_quote.customer_id,
    v_quote.id,
    '',
    current_date,
    p_expected_delivery_date,
    'pending',
    p_priority,
    v_quote.customer_snapshot,
    v_quote.business_snapshot,
    v_quote.subtotal,
    v_quote.item_discount_total,
    v_quote.customer_discount_percentage,
    v_quote.customer_discount_amount,
    v_quote.additional_discount,
    v_quote.shipping_charges,
    v_quote.adjustment_amount,
    v_quote.taxable_amount,
    v_quote.cgst_amount,
    v_quote.sgst_amount,
    v_quote.igst_amount,
    v_quote.total_tax,
    v_quote.grand_total,
    v_quote.tax_mode,
    v_quote.place_of_supply,
    v_quote.payment_terms_snapshot,
    coalesce(nullif(trim(coalesce(p_notes, '')), ''), v_quote.notes),
    nullif(trim(coalesce(p_internal_notes, '')), ''),
    v_user_id
  )
  returning id, order_number into v_order_id, v_order_number;

  insert into public.order_items (
    business_id,
    order_id,
    product_id,
    variant_id,
    product_name_snapshot,
    product_sku_snapshot,
    variant_snapshot,
    unit_snapshot,
    specifications_snapshot,
    quantity,
    original_unit_price,
    unit_price,
    is_price_overridden,
    item_discount_percent,
    item_discount_amount,
    gst_rate,
    taxable_amount,
    cgst_amount,
    sgst_amount,
    igst_amount,
    line_total
  )
  select
    p_business_id,
    v_order_id,
    qi.product_id,
    qi.variant_id,
    qi.product_name_snapshot,
    qi.sku_snapshot,
    qi.variant_description_snapshot,
    qi.unit_snapshot,
    qi.specifications_snapshot,
    qi.quantity,
    qi.original_unit_price,
    qi.unit_price,
    qi.is_price_overridden,
    qi.item_discount_percentage,
    qi.item_discount_amount,
    qi.gst_rate,
    qi.taxable_amount,
    qi.cgst_amount,
    qi.sgst_amount,
    qi.igst_amount,
    qi.total_amount
  from public.quotation_items qi
  where qi.quotation_id = v_quote.id
    and qi.business_id = p_business_id;

  insert into public.order_status_history (
    business_id,
    order_id,
    from_status,
    to_status,
    note,
    changed_by
  )
  values (
    p_business_id,
    v_order_id,
    null,
    'pending',
    'Order created from accepted quotation ' || v_quote.quotation_number || '.',
    v_user_id
  );

  insert into public.customer_activity (
    business_id,
    customer_id,
    activity_type,
    description,
    metadata
  )
  values (
    p_business_id,
    v_quote.customer_id,
    'order_created',
    'Order ' || v_order_number || ' created from quotation ' || v_quote.quotation_number || '.',
    jsonb_build_object(
      'order_id', v_order_id,
      'order_number', v_order_number,
      'quotation_id', v_quote.id,
      'quotation_number', v_quote.quotation_number,
      'grand_total', v_quote.grand_total
    )
  );

  return jsonb_build_object(
    'order_id', v_order_id,
    'already_existed', false
  );
end;
$$;

-- 6. Enable Row Level Security
alter table public.orders enable row level security;
alter table public.order_items enable row level security;
alter table public.order_status_history enable row level security;

-- Orders RLS (no DELETE policy for authenticated users to preserve order history)
drop policy if exists "Members can view business orders" on public.orders;
create policy "Members can view business orders"
  on public.orders for select
  using (public.is_business_member(business_id));

drop policy if exists "Members can insert business orders" on public.orders;
create policy "Members can insert business orders"
  on public.orders for insert
  with check (public.is_business_member(business_id));

drop policy if exists "Members can update business orders" on public.orders;
create policy "Members can update business orders"
  on public.orders for update
  using (public.is_business_member(business_id))
  with check (public.is_business_member(business_id));

-- Order Items RLS
drop policy if exists "Members can view order items" on public.order_items;
create policy "Members can view order items"
  on public.order_items for select
  using (public.is_business_member(business_id));

drop policy if exists "Members can insert order items" on public.order_items;
create policy "Members can insert order items"
  on public.order_items for insert
  with check (public.is_business_member(business_id));

drop policy if exists "Members can update order items" on public.order_items;
create policy "Members can update order items"
  on public.order_items for update
  using (public.is_business_member(business_id))
  with check (public.is_business_member(business_id));

drop policy if exists "Members can delete pending order items" on public.order_items;
create policy "Members can delete pending order items"
  on public.order_items for delete
  using (
    public.is_business_member(business_id)
    and exists (
      select 1 from public.orders o
      where o.id = order_id
        and o.business_id = business_id
        and o.status = 'pending'
    )
  );

-- Order Status History RLS
drop policy if exists "Members can view order status history" on public.order_status_history;
create policy "Members can view order status history"
  on public.order_status_history for select
  using (public.is_business_member(business_id));

drop policy if exists "Members can insert order status history" on public.order_status_history;
create policy "Members can insert order status history"
  on public.order_status_history for insert
  with check (public.is_business_member(business_id));

-- 7. Explicit Table & Function Grants
grant select, insert, update on table public.orders to authenticated;
grant select, insert, update, delete on table public.order_items to authenticated;
grant select, insert on table public.order_status_history to authenticated;
grant select on table public.business_order_counters to authenticated;

grant all on table public.orders to service_role;
grant all on table public.order_items to service_role;
grant all on table public.order_status_history to service_role;
grant all on table public.business_order_counters to service_role;

grant execute on function public.next_order_number(uuid) to authenticated, service_role;
grant execute on function public.convert_quotation_to_order(uuid, uuid, date, text, text, text) to authenticated, service_role;
