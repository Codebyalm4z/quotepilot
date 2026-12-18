-- QuotePilot Migration 0005: Multi-Industry Product Catalogue, Variants, Pricing Tiers & Product Images

-- 1. Products
create table if not exists public.products (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses(id) on delete cascade,
  name text not null,
  sku text not null,
  industry text not null check (industry in ('fashion', 'industrial', 'textile', 'electronics', 'general')),
  category text not null,
  brand text,
  description text,
  unit text not null default 'piece',
  moq integer not null default 1 check (moq >= 1),
  base_wholesale_price numeric(12,2) not null check (base_wholesale_price >= 0),
  stock_quantity integer not null default 0 check (stock_quantity >= 0),
  gst_rate numeric(5,2) not null default 18.00 check (gst_rate >= 0 and gst_rate <= 100),
  hsn_code text,
  attributes jsonb not null default '{}'::jsonb,
  images jsonb not null default '[]'::jsonb,
  status text not null default 'active' check (status in ('active', 'inactive')),
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now()),
  unique (business_id, sku),
  constraint chk_fashion_categories check (
    industry <> 'fashion' or category in ('Kurtis', 'Shirts', 'Shoes')
  )
);

create index if not exists idx_products_business on public.products (business_id);
create index if not exists idx_products_business_status on public.products (business_id, status);
create index if not exists idx_products_business_industry_cat on public.products (business_id, industry, category);
create index if not exists idx_products_name_search on public.products (business_id, name);

drop trigger if exists set_products_updated_at on public.products;
create trigger set_products_updated_at
  before update on public.products
  for each row execute function public.handle_updated_at();

-- 2. Product Variants
create table if not exists public.product_variants (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses(id) on delete cascade,
  product_id uuid not null references public.products(id) on delete cascade,
  sku text not null,
  variant_name text not null,
  size text,
  colour text,
  design text,
  attributes jsonb not null default '{}'::jsonb,
  wholesale_price numeric(12,2) not null check (wholesale_price >= 0),
  stock_quantity integer not null default 0 check (stock_quantity >= 0),
  is_active boolean not null default true,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now()),
  unique (business_id, sku)
);

create index if not exists idx_product_variants_business on public.product_variants (business_id);
create index if not exists idx_product_variants_product on public.product_variants (product_id);

drop trigger if exists set_product_variants_updated_at on public.product_variants;
create trigger set_product_variants_updated_at
  before update on public.product_variants
  for each row execute function public.handle_updated_at();

-- 3. Product Pricing Tiers (Quantity-based wholesale pricing)
create table if not exists public.product_pricing_tiers (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses(id) on delete cascade,
  product_id uuid not null references public.products(id) on delete cascade,
  variant_id uuid references public.product_variants(id) on delete cascade,
  min_qty integer not null check (min_qty >= 1),
  max_qty integer check (max_qty is null or max_qty >= min_qty),
  unit_price numeric(12,2) not null check (unit_price >= 0),
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now())
);

create index if not exists idx_pricing_tiers_business on public.product_pricing_tiers (business_id);
create index if not exists idx_pricing_tiers_product on public.product_pricing_tiers (product_id, min_qty);

drop trigger if exists set_product_pricing_tiers_updated_at on public.product_pricing_tiers;
create trigger set_product_pricing_tiers_updated_at
  before update on public.product_pricing_tiers
  for each row execute function public.handle_updated_at();

-- 4. Enable Row Level Security
alter table public.products enable row level security;
alter table public.product_variants enable row level security;
alter table public.product_pricing_tiers enable row level security;

-- Products RLS
drop policy if exists "Members can view business products" on public.products;
create policy "Members can view business products"
  on public.products for select
  using (public.is_business_member(business_id));

drop policy if exists "Members can insert business products" on public.products;
create policy "Members can insert business products"
  on public.products for insert
  with check (public.is_business_member(business_id));

drop policy if exists "Members can update business products" on public.products;
create policy "Members can update business products"
  on public.products for update
  using (public.is_business_member(business_id))
  with check (public.is_business_member(business_id));

drop policy if exists "Members can delete business products" on public.products;
create policy "Members can delete business products"
  on public.products for delete
  using (public.is_business_member(business_id));

-- Product Variants RLS
drop policy if exists "Members can view product variants" on public.product_variants;
create policy "Members can view product variants"
  on public.product_variants for select
  using (public.is_business_member(business_id));

drop policy if exists "Members can insert product variants" on public.product_variants;
create policy "Members can insert product variants"
  on public.product_variants for insert
  with check (public.is_business_member(business_id));

drop policy if exists "Members can update product variants" on public.product_variants;
create policy "Members can update product variants"
  on public.product_variants for update
  using (public.is_business_member(business_id))
  with check (public.is_business_member(business_id));

drop policy if exists "Members can delete product variants" on public.product_variants;
create policy "Members can delete product variants"
  on public.product_variants for delete
  using (public.is_business_member(business_id));

-- Pricing Tiers RLS
drop policy if exists "Members can view pricing tiers" on public.product_pricing_tiers;
create policy "Members can view pricing tiers"
  on public.product_pricing_tiers for select
  using (public.is_business_member(business_id));

drop policy if exists "Members can insert pricing tiers" on public.product_pricing_tiers;
create policy "Members can insert pricing tiers"
  on public.product_pricing_tiers for insert
  with check (public.is_business_member(business_id));

drop policy if exists "Members can update pricing tiers" on public.product_pricing_tiers;
create policy "Members can update pricing tiers"
  on public.product_pricing_tiers for update
  using (public.is_business_member(business_id))
  with check (public.is_business_member(business_id));

drop policy if exists "Members can delete pricing tiers" on public.product_pricing_tiers;
create policy "Members can delete pricing tiers"
  on public.product_pricing_tiers for delete
  using (public.is_business_member(business_id));

-- 5. Explicit table grants
grant select, insert, update, delete on table public.products to authenticated;
grant select, insert, update, delete on table public.product_variants to authenticated;
grant select, insert, update, delete on table public.product_pricing_tiers to authenticated;

grant all on table public.products to service_role;
grant all on table public.product_variants to service_role;
grant all on table public.product_pricing_tiers to service_role;

-- 6. Storage bucket for product images
insert into storage.buckets (id, name, public)
values ('product-images', 'product-images', true)
on conflict (id) do nothing;

drop policy if exists "Public read access for product images" on storage.objects;
create policy "Public read access for product images"
  on storage.objects
  for select
  using (bucket_id = 'product-images');

drop policy if exists "Business members can upload product images" on storage.objects;
create policy "Business members can upload product images"
  on storage.objects
  for insert
  with check (
    bucket_id = 'product-images'
    and auth.uid() is not null
    and (storage.foldername(name))[1] is not null
    and public.is_business_member(((storage.foldername(name))[1])::uuid)
  );

drop policy if exists "Business members can delete product images" on storage.objects;
create policy "Business members can delete product images"
  on storage.objects
  for delete
  using (
    bucket_id = 'product-images'
    and auth.uid() is not null
    and (storage.foldername(name))[1] is not null
    and public.is_business_member(((storage.foldername(name))[1])::uuid)
  );
