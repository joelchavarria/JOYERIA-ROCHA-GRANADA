-- Private objects; only registered photos of published products are public.
-- Uploads are staged first, then registered in product_photos in a transaction.
-- See STORAGE.md for orphan cleanup and the limits of direct upload policies.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('product-photos', 'product-photos', false, 8388608,
        array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do update set public = false,
  file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

-- Match the product identifier embedded in each registered object's path.
alter table public.product_photos add constraint product_photo_storage_path_check
  check (storage_path ~ ('^products/' || product_id::text || '/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.(jpg|jpeg|png|webp)$'));

create policy product_photo_published_read on storage.objects for select to anon, authenticated
using (bucket_id = 'product-photos' and exists (
  select 1 from public.product_photos photo
  join public.products product on product.id = photo.product_id
  where photo.storage_path = storage.objects.name and product.status = 'published'
));

create policy product_photo_admin_read on storage.objects for select to authenticated
using (bucket_id = 'product-photos' and private.is_store_admin());

create policy product_photo_admin_upload on storage.objects for insert to authenticated
with check (
  bucket_id = 'product-photos' and private.is_store_admin()
  and name ~ '^products/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.(jpg|jpeg|png|webp)$'
  and exists (select 1 from public.products product where product.id::text = split_part(storage.objects.name, '/', 2))
);

-- Never overwrite objects. Unlink metadata first, maintaining the publication rule.
create policy product_photo_admin_delete_unreferenced on storage.objects for delete to authenticated
using (bucket_id = 'product-photos' and private.is_store_admin() and not exists (
  select 1 from public.product_photos photo where photo.storage_path = storage.objects.name
));
