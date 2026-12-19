-- Relational references only; no RPC removes bytes from object storage.
-- Disable deletion until there is a verified, concurrency-safe cleanup workflow.
drop policy if exists product_photo_admin_delete_unreferenced on storage.objects;

-- Allow swapping positions atomically while retaining stable photo IDs.
alter table public.product_photos drop constraint product_photos_product_id_position_key;
alter table public.product_photos add constraint product_photos_product_id_position_key
  unique(product_id, position) deferrable initially immediate;

create function public.set_product_photos(p_product_id uuid, p_expected_paths text[], p_storage_paths text[])
returns uuid language plpgsql security definer set search_path = '' as $$
declare v_status text; v_current text[]; v_path text; v_count integer;
begin
  if auth.uid() is null or not private.is_store_admin() then raise exception 'Not authorized' using errcode = '42501'; end if;
  if p_product_id is null or p_expected_paths is null or p_storage_paths is null
    or coalesce(array_ndims(p_storage_paths), 1) <> 1 or coalesce(array_ndims(p_expected_paths), 1) <> 1 then
    raise exception 'Invalid photo list' using errcode = '22023';
  end if;
  v_count := cardinality(p_storage_paths);
  if v_count > 4 or exists (select 1 from unnest(p_storage_paths) as x(path) where x.path is null)
    or (select count(distinct path) from unnest(p_storage_paths) as x(path)) <> v_count then
    raise exception 'Invalid photo list' using errcode = '22023';
  end if;
  select status into v_status from public.products where id = p_product_id for update;
  if not found then raise exception 'Product not found' using errcode = '22023'; end if;
  select coalesce(array_agg(storage_path order by position), array[]::text[]) into v_current
    from public.product_photos where product_id = p_product_id;
  if v_current = p_storage_paths then return p_product_id; end if;
  if v_current <> p_expected_paths then raise exception 'Photo list changed; reload' using errcode = '40001'; end if;
  if v_status = 'published' and v_count = 0 then raise exception 'A published product requires at least one photo' using errcode = '22023'; end if;
  -- Validate product-specific path and lock object metadata while writing references.
  for v_path in select path from unnest(p_storage_paths) as x(path) order by path loop
    if length(v_path) > 512 or v_path !~ ('^products/' || p_product_id::text || '/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.(jpg|jpeg|png|webp)$') then
      raise exception 'Invalid photo path' using errcode = '22023';
    end if;
    perform 1 from storage.objects where bucket_id = 'product-photos' and name = v_path for key share;
    if not found then raise exception 'Photo object does not exist' using errcode = '22023'; end if;
  end loop;
  set constraints public.product_photos_product_id_position_key deferred;
  delete from public.product_photos where product_id = p_product_id and not (storage_path = any(p_storage_paths));
  update public.product_photos photo set position = items.pos::smallint
    from unnest(p_storage_paths) with ordinality as items(path,pos)
    where photo.product_id = p_product_id and photo.storage_path = items.path;
  insert into public.product_photos(product_id,storage_path,position)
    select p_product_id, items.path, items.pos::smallint from unnest(p_storage_paths) with ordinality as items(path,pos)
    where not exists (select 1 from public.product_photos photo where photo.product_id = p_product_id and photo.storage_path = items.path);
  return p_product_id;
end $$;
revoke all on function public.set_product_photos(uuid,text[],text[]) from public, anon, authenticated, service_role;
grant execute on function public.set_product_photos(uuid,text[],text[]) to authenticated;

create function public.set_product_publication(p_product_id uuid, p_expected_status text, p_publish boolean)
returns uuid language plpgsql security definer set search_path = '' as $$
declare v_status text; v_target text;
begin
  if auth.uid() is null or not private.is_store_admin() then raise exception 'Not authorized' using errcode = '42501'; end if;
  if p_product_id is null or p_expected_status is null or p_publish is null then raise exception 'Invalid publication request' using errcode = '22023'; end if;
  v_target := case when p_publish then 'published' else 'draft' end;
  select status into v_status from public.products where id = p_product_id for update;
  if not found then raise exception 'Product not found' using errcode = '22023'; end if;
  if v_status = v_target then return p_product_id; end if;
  if v_status <> p_expected_status then raise exception 'Product status changed; reload' using errcode = '40001'; end if;
  if v_status not in ('draft','published') then raise exception 'Archived products cannot change publication status' using errcode = '22023'; end if;
  if p_publish and not exists (select 1 from public.product_photos where product_id = p_product_id) then
    raise exception 'A published product requires at least one photo' using errcode = '22023';
  end if;
  update public.products set status = v_target, updated_at = now() where id = p_product_id;
  return p_product_id;
end $$;
revoke all on function public.set_product_publication(uuid,text,boolean) from public, anon, authenticated, service_role;
grant execute on function public.set_product_publication(uuid,text,boolean) to authenticated;
