-- QuotePilot Migration 0008: Database-Level Multi-Tenant Integrity for Quotations
-- Enforces composite (business_id, ...) foreign keys across quotations, quotation_items,
-- quotation_status_history, customers, products, and product_variants.

-- 1. Composite unique constraints on parent tables
do $$
begin
  if not exists (
    select 1 from pg_constraint where conname = 'uq_customers_business_id_id'
  ) then
    alter table public.customers
      add constraint uq_customers_business_id_id unique (business_id, id);
  end if;

  if not exists (
    select 1 from pg_constraint where conname = 'uq_products_business_id_id'
  ) then
    alter table public.products
      add constraint uq_products_business_id_id unique (business_id, id);
  end if;

  if not exists (
    select 1 from pg_constraint where conname = 'uq_product_variants_business_product_id'
  ) then
    alter table public.product_variants
      add constraint uq_product_variants_business_product_id unique (business_id, product_id, id);
  end if;

  if not exists (
    select 1 from pg_constraint where conname = 'uq_quotations_business_id_id'
  ) then
    alter table public.quotations
      add constraint uq_quotations_business_id_id unique (business_id, id);
  end if;
end $$;

-- 2. Replace single-column customer FK on quotations with tenant-scoped composite FK
alter table public.quotations
  drop constraint if exists quotations_customer_id_fkey;

alter table public.quotations
  drop constraint if exists fk_quotations_business_customer;

alter table public.quotations
  add constraint fk_quotations_business_customer
  foreign key (business_id, customer_id)
  references public.customers (business_id, id)
  on delete restrict;

-- 3. Replace single-column FKs on quotation_items with tenant-scoped composite FKs
alter table public.quotation_items
  drop constraint if exists quotation_items_quotation_id_fkey,
  drop constraint if exists quotation_items_product_id_fkey,
  drop constraint if exists quotation_items_variant_id_fkey;

alter table public.quotation_items
  drop constraint if exists fk_quotation_items_business_quotation,
  drop constraint if exists fk_quotation_items_business_product,
  drop constraint if exists fk_quotation_items_business_product_variant,
  drop constraint if exists chk_variant_requires_product;

alter table public.quotation_items
  add constraint fk_quotation_items_business_quotation
  foreign key (business_id, quotation_id)
  references public.quotations (business_id, id)
  on delete cascade;

alter table public.quotation_items
  add constraint fk_quotation_items_business_product
  foreign key (business_id, product_id)
  references public.products (business_id, id)
  on delete set null (product_id);

alter table public.quotation_items
  add constraint fk_quotation_items_business_product_variant
  foreign key (business_id, product_id, variant_id)
  references public.product_variants (business_id, product_id, id)
  on delete set null (variant_id);

alter table public.quotation_items
  add constraint chk_variant_requires_product
  check (variant_id is null or product_id is not null);

-- 4. Replace single-column quotation FK on quotation_status_history with tenant-scoped composite FK
alter table public.quotation_status_history
  drop constraint if exists quotation_status_history_quotation_id_fkey;

alter table public.quotation_status_history
  drop constraint if exists fk_quotation_history_business_quotation;

alter table public.quotation_status_history
  add constraint fk_quotation_history_business_quotation
  foreign key (business_id, quotation_id)
  references public.quotations (business_id, id)
  on delete cascade;
