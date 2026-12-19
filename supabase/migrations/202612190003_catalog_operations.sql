-- Authenticated catalog editing only. Publishing and Storage remain disabled.
-- Callers choose stable UUIDs for creation and retries. Direct table writes remain revoked.
create unique index product_variant_attributes_unique on public.product_variants
  (product_id, lower(trim(coalesce(color, ''))), lower(trim(coalesce(size, ''))));

create function public.save_product(
  p_id uuid, p_name text, p_slug text, p_description text,
  p_material text, p_category_id uuid, p_featured boolean
) returns uuid language plpgsql security definer set search_path = '' as $$
declare v_id uuid;
begin
  if auth.uid() is null or not private.is_store_admin() then
    raise exception 'Not authorized' using errcode = '42501';
  end if;
  if p_id is null or p_name is null or length(trim(p_name)) not between 1 and 200
    or p_slug is null or length(p_slug) > 200 or p_slug !~ '^[a-z0-9]+(-[a-z0-9]+)*$'
    or length(coalesce(p_description, '')) > 5000
    or length(coalesce(p_material, '')) > 120 or p_featured is null then
    raise exception 'Invalid product' using errcode = '22023';
  end if;
  -- Status and photos cannot be changed here. New products are always drafts.
  insert into public.products(id, name, slug, description, material, category_id, featured, status)
    values(p_id, trim(p_name), p_slug, coalesce(p_description, ''), nullif(trim(p_material), ''), p_category_id, p_featured, 'draft')
  on conflict (id) do update set name = excluded.name, slug = excluded.slug,
    description = excluded.description, material = excluded.material,
    category_id = excluded.category_id, featured = excluded.featured, updated_at = now()
  returning id into v_id;
  return v_id;
end $$;
revoke all on function public.save_product(uuid, text, text, text, text, uuid, boolean) from public, anon, authenticated;
grant execute on function public.save_product(uuid, text, text, text, text, uuid, boolean) to authenticated;

create function public.save_variant(
  p_id uuid, p_product_id uuid, p_sku text, p_color text, p_size text,
  p_price_minor bigint, p_currency text, p_made_to_order boolean, p_active boolean
) returns uuid language plpgsql security definer set search_path = '' as $$
declare v_id uuid;
begin
  if auth.uid() is null or not private.is_store_admin() then
    raise exception 'Not authorized' using errcode = '42501';
  end if;
  if p_id is null or p_product_id is null or length(coalesce(p_sku, '')) > 80
    or length(coalesce(p_color, '')) > 80 or length(coalesce(p_size, '')) > 80
    or p_price_minor is null or p_price_minor not between 0 and 1000000000000
    or p_currency is null or p_currency !~ '^[A-Z]{3}$'
    or p_made_to_order is null or p_active is null then
    raise exception 'Invalid variant' using errcode = '22023';
  end if;
  -- Initial stock is always zero; updates must use adjust_inventory to keep an audit trail.
  insert into public.product_variants(id, product_id, sku, color, size, price_minor, currency, made_to_order, active, stock_quantity)
    values(p_id, p_product_id, nullif(trim(p_sku), ''), nullif(trim(p_color), ''), nullif(trim(p_size), ''), p_price_minor, p_currency, p_made_to_order, p_active, 0)
  on conflict (id) do update set sku = excluded.sku, color = excluded.color, size = excluded.size,
    price_minor = excluded.price_minor, currency = excluded.currency,
    made_to_order = excluded.made_to_order, active = excluded.active
  where public.product_variants.product_id = excluded.product_id
  returning id into v_id;
  if v_id is null then raise exception 'Variant cannot be moved to another product' using errcode = '22023'; end if;
  return v_id;
end $$;
revoke all on function public.save_variant(uuid, uuid, text, text, text, bigint, text, boolean, boolean) from public, anon, authenticated;
grant execute on function public.save_variant(uuid, uuid, text, text, text, bigint, text, boolean, boolean) to authenticated;
