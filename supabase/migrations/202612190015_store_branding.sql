-- Public brand assets are immutable uploads; publication changes only their references.
alter table public.store_settings
  add column cover_path text,
  add column branding_version bigint not null default 0 check (branding_version >= 0);

insert into storage.buckets(id, name, public, file_size_limit, allowed_mime_types)
values ('store-branding', 'store-branding', true, 524288, array['image/webp', 'image/jpeg'])
on conflict (id) do update set public = excluded.public,
  file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

create policy store_branding_admin_read on storage.objects for select to authenticated
using (bucket_id = 'store-branding' and private.is_store_admin());
create policy store_branding_admin_upload on storage.objects for insert to authenticated
with check (bucket_id = 'store-branding' and private.is_store_admin()
  and name ~ '^(logo|cover)/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.(webp|jpg)$');

-- A shared transaction lock serializes orphan removal and publication, including
-- the case where store_settings has not been created yet. The volatile function
-- reads the latest settings after waiting; a plain NOT EXISTS policy could race.
create function private.can_delete_store_branding(p_path text) returns boolean
language plpgsql volatile security definer set search_path = '' as $$
declare v_settings public.store_settings%rowtype;
begin
  if auth.uid() is null or not private.is_store_admin() then return false; end if;
  perform pg_advisory_xact_lock(7806645, 15);
  select * into v_settings from public.store_settings where id = true for update;
  return not found or (v_settings.logo_path is distinct from p_path and v_settings.cover_path is distinct from p_path);
end $$;
revoke all on function private.can_delete_store_branding(text) from public, anon, authenticated, service_role;
grant execute on function private.can_delete_store_branding(text) to authenticated;

create policy store_branding_admin_delete_unreferenced on storage.objects for delete to authenticated
using (bucket_id = 'store-branding' and private.can_delete_store_branding(name));
-- No UPDATE policy and no anon SELECT policy: no overwrite or public listing.

create function public.public_store_branding() returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('business_name', business_name, 'logo_path', logo_path,
                           'cover_path', cover_path, 'branding_version', branding_version)
    from public.store_settings where id = true
$$;
revoke all on function public.public_store_branding() from public, anon, authenticated, service_role;
grant execute on function public.public_store_branding() to anon, authenticated;

create function public.save_store_branding(p_logo_path text, p_cover_path text, p_expected_version bigint)
returns bigint language plpgsql security definer set search_path = '' as $$
declare v_settings public.store_settings%rowtype; v_path text; v_version bigint;
begin
  if auth.uid() is null or not private.is_store_admin() then
    raise exception 'Not authorized' using errcode = '42501';
  end if;
  if p_expected_version is null or p_expected_version < 0
    or (p_logo_path is not null and p_logo_path !~ '^logo/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.(webp|jpg)$')
    or (p_cover_path is not null and p_cover_path !~ '^cover/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.(webp|jpg)$') then
    raise exception 'Invalid brand assets' using errcode = '22023';
  end if;
  perform pg_advisory_xact_lock(7806645, 15);
  select * into v_settings from public.store_settings where id = true for update;
  if not found then raise exception 'Configure the store before its brand assets' using errcode = '22023'; end if;
  if v_settings.branding_version <> p_expected_version then
    if v_settings.logo_path is not distinct from p_logo_path and v_settings.cover_path is not distinct from p_cover_path then
      return v_settings.branding_version;
    end if;
    raise exception 'Brand assets changed; reload before saving' using errcode = '22023';
  end if;
  for v_path in select path from unnest(array[p_logo_path, p_cover_path]) as item(path) where path is not null order by path loop
    perform 1 from storage.objects where bucket_id = 'store-branding' and name = v_path for key share;
    if not found then raise exception 'Brand asset object does not exist' using errcode = '22023'; end if;
  end loop;
  update public.store_settings set logo_path = p_logo_path, cover_path = p_cover_path,
    branding_version = branding_version + 1 where id = true returning branding_version into v_version;
  return v_version;
end $$;
revoke all on function public.save_store_branding(text,text,bigint) from public, anon, authenticated, service_role;
grant execute on function public.save_store_branding(text,text,bigint) to authenticated;
revoke insert, update, delete, truncate, references, trigger on public.store_settings from public, anon, authenticated;
