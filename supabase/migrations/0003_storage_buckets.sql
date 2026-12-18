-- QuotePilot Migration 0003: Storage Bucket for Business Logos

insert into storage.buckets (id, name, public)
values ('business-logos', 'business-logos', true)
on conflict (id) do nothing;

drop policy if exists "Public read access for business logos" on storage.objects;
create policy "Public read access for business logos"
  on storage.objects
  for select
  using (bucket_id = 'business-logos');

drop policy if exists "Business admins can upload business logos" on storage.objects;
create policy "Business admins can upload business logos"
  on storage.objects
  for insert
  with check (
    bucket_id = 'business-logos'
    and auth.uid() is not null
    and (storage.foldername(name))[1] is not null
    and public.is_business_admin(((storage.foldername(name))[1])::uuid)
  );

drop policy if exists "Business admins can update business logos" on storage.objects;
create policy "Business admins can update business logos"
  on storage.objects
  for update
  using (
    bucket_id = 'business-logos'
    and auth.uid() is not null
    and (storage.foldername(name))[1] is not null
    and public.is_business_admin(((storage.foldername(name))[1])::uuid)
  );
