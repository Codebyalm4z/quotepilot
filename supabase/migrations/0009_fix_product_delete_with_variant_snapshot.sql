-- QuotePilot Migration 0009: Preserve Quotation Item Snapshots When Deleting a Product With Variants
-- Clears both product_id and variant_id atomically BEFORE DELETE on public.products so
-- chk_variant_requires_product is satisfied during product deletion while keeping snapshots intact.

create or replace function public.clear_quotation_item_refs_on_product_delete()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  update public.quotation_items
  set variant_id = null,
      product_id = null
  where product_id = old.id
    and business_id = old.business_id;
  return old;
end;
$$;

drop trigger if exists trg_clear_quotation_item_refs_on_product_delete on public.products;
create trigger trg_clear_quotation_item_refs_on_product_delete
  before delete on public.products
  for each row execute function public.clear_quotation_item_refs_on_product_delete();
