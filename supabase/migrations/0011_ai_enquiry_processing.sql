-- QuotePilot Migration 0011: AI Enquiry Processing
-- Stores customer enquiries, structured AI extraction, catalogue matches, missing info,
-- and optional linkage to a drafted quotation with strict multi-tenant RLS.

create table if not exists public.enquiries (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses(id) on delete cascade,
  customer_id uuid,
  quotation_id uuid,
  source text not null default 'manual'
    check (source in ('whatsapp', 'email', 'manual')),
  original_message text not null
    check (char_length(trim(original_message)) > 0 and char_length(original_message) <= 10000),
  extracted_data jsonb not null default '{}'::jsonb,
  matched_products jsonb not null default '[]'::jsonb,
  missing_information jsonb not null default '[]'::jsonb,
  processing_status text not null default 'received'
    check (processing_status in ('received', 'processing', 'needs_information', 'ready_for_review', 'converted', 'failed')),
  error_message text,
  ai_model text,
  submission_hash text,
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now()),
  constraint uq_enquiries_business_id_id unique (business_id, id),
  constraint fk_enquiries_business_customer foreign key (business_id, customer_id)
    references public.customers (business_id, id) on delete set null (customer_id),
  constraint fk_enquiries_business_quotation foreign key (business_id, quotation_id)
    references public.quotations (business_id, id) on delete set null (quotation_id)
);

create index if not exists idx_enquiries_business on public.enquiries (business_id);
create index if not exists idx_enquiries_business_status on public.enquiries (business_id, processing_status);
create index if not exists idx_enquiries_business_created on public.enquiries (business_id, created_at desc);
create index if not exists idx_enquiries_submission_hash on public.enquiries (business_id, submission_hash);

drop trigger if exists set_enquiries_updated_at on public.enquiries;
create trigger set_enquiries_updated_at
  before update on public.enquiries
  for each row execute function public.handle_updated_at();

-- Enable Row Level Security
alter table public.enquiries enable row level security;

drop policy if exists "Members can view business enquiries" on public.enquiries;
create policy "Members can view business enquiries"
  on public.enquiries for select
  using (public.is_business_member(business_id));

drop policy if exists "Members can insert business enquiries" on public.enquiries;
create policy "Members can insert business enquiries"
  on public.enquiries for insert
  with check (public.is_business_member(business_id));

drop policy if exists "Members can update business enquiries" on public.enquiries;
create policy "Members can update business enquiries"
  on public.enquiries for update
  using (public.is_business_member(business_id))
  with check (public.is_business_member(business_id));

drop policy if exists "Members can delete non-converted enquiries" on public.enquiries;
create policy "Members can delete non-converted enquiries"
  on public.enquiries for delete
  using (
    public.is_business_member(business_id)
    and processing_status <> 'converted'
  );

-- Explicit table grants
grant select, insert, update, delete on table public.enquiries to authenticated;
grant all on table public.enquiries to service_role;
