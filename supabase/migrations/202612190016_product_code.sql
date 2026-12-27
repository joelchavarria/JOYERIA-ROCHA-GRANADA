-- Optional entrepreneur-defined product code. Existing products remain valid.
alter table public.products add column product_code text;
alter table public.products add constraint products_product_code_length
  check (product_code is null or length(trim(product_code)) between 1 and 120);
create unique index products_product_code_unique
  on public.products (lower(trim(product_code)))
  where product_code is not null;

-- New signature keeps the previous RPC available for older clients and scripts.
create function public.save_product(
  p_id uuid, p_name text, p_slug text, p_description text,
  p_material text, p_category_id uuid, p_featured boolean, p_product_code text
) returns uuid language plpgsql security definer set search_path = '' as $$
declare v_id uuid;
begin
  if auth.uid() is null or not private.is_store_admin() then
    raise exception 'Not authorized' using errcode = '42501';
  end if;
  if p_id is null or p_name is null or length(trim(p_name)) not between 1 and 200
    or p_slug is null or length(p_slug) > 200 or p_slug !~ '^[a-z0-9]+(-[a-z0-9]+)*$'
    or length(coalesce(p_description, '')) > 5000
    or length(coalesce(p_material, '')) > 120 or p_featured is null
    or (p_product_code is not null and length(trim(p_product_code)) not between 1 and 120) then
    raise exception 'Invalid product' using errcode = '22023';
  end if;
  insert into public.products(id, name, slug, description, material, category_id, featured, product_code, status)
    values(p_id, trim(p_name), p_slug, coalesce(p_description, ''), nullif(trim(p_material), ''),
      p_category_id, p_featured, nullif(trim(p_product_code), ''), 'draft')
  on conflict (id) do update set name = excluded.name, slug = excluded.slug,
    description = excluded.description, material = excluded.material,
    category_id = excluded.category_id, featured = excluded.featured,
    product_code = excluded.product_code, updated_at = now()
  returning id into v_id;
  return v_id;
end $$;
revoke all on function public.save_product(uuid, text, text, text, text, uuid, boolean, text) from public, anon, authenticated;
grant execute on function public.save_product(uuid, text, text, text, text, uuid, boolean, text) to authenticated;
