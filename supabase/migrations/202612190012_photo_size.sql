-- Restrict future uploads at the Storage service as well as in the admin UI.
-- This metadata limit does not inspect actual file contents or resize existing objects.
update storage.buckets set file_size_limit = 524288,
  allowed_mime_types = array['image/jpeg', 'image/png', 'image/webp']
where id = 'product-photos';

do $$ begin
  if not exists (select 1 from storage.buckets where id = 'product-photos') then
    raise exception 'product-photos bucket does not exist';
  end if;
end $$;
