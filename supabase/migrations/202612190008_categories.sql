-- Category creation is limited to store administrators and is safe to retry.
create function public.save_category(p_id uuid, p_name text, p_slug text)
returns uuid language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null or not private.is_store_admin() then
    raise exception 'Not authorized' using errcode = '42501';
  end if;
  if p_id is null or p_name is null or length(trim(p_name)) not between 1 and 120
    or p_slug is null or length(p_slug) > 120 or p_slug !~ '^[a-z0-9]+(-[a-z0-9]+)*$' then
    raise exception 'Invalid category' using errcode = '22023';
  end if;
  insert into public.categories (id, name, slug) values (p_id, trim(p_name), p_slug)
    on conflict (id) do update set name = excluded.name, slug = excluded.slug;
  return p_id;
end $$;
revoke all on function public.save_category(uuid, text, text) from public, anon, authenticated;
grant execute on function public.save_category(uuid, text, text) to authenticated;
