-- The storefront must NEVER receive the service-role key. This RPC is deliberately
-- inaccessible to anon/authenticated and requires an independently secured backend.
create table private.order_request_keys (
  request_id uuid primary key,
  payload jsonb not null,
  order_id uuid references public.order_requests(id),
  created_at timestamptz not null default now()
);
revoke all on private.order_request_keys from public, anon, authenticated, service_role;

create function public.create_order_request(
  p_request_id uuid, p_customer_name text, p_customer_phone text,
  p_delivery_address text, p_notes text, p_lines jsonb
) returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  v_payload jsonb; v_saved private.order_request_keys%rowtype;
  v_item jsonb; v_variant record; v_variant_id uuid; v_quantity integer;
  v_count integer; v_currency text; v_order_id uuid; v_reference text; v_result jsonb;
begin
  if p_request_id is null or p_customer_name is null or length(trim(p_customer_name)) not between 1 and 120
    or p_customer_phone is null or length(trim(p_customer_phone)) not between 7 and 30
    or trim(p_customer_phone) !~ '^[+0-9 ().-]+$'
    or length(regexp_replace(p_customer_phone, '[^0-9]', '', 'g')) not between 7 and 15
    or length(coalesce(p_delivery_address, '')) > 500 or length(coalesce(p_notes, '')) > 1000
    or p_lines is null or jsonb_typeof(p_lines) <> 'array' then
    raise exception 'Invalid order request' using errcode = '22023';
  end if;
  v_count := jsonb_array_length(p_lines);
  if v_count not between 1 and 50 then raise exception 'Invalid order line count' using errcode = '22023'; end if;
  v_payload := jsonb_build_object('name',trim(p_customer_name),'phone',trim(p_customer_phone),
    'address',nullif(trim(p_delivery_address),''),'notes',nullif(trim(p_notes),''),'lines',p_lines);
  insert into private.order_request_keys(request_id,payload) values(p_request_id,v_payload) on conflict do nothing;
  select * into v_saved from private.order_request_keys where request_id = p_request_id for update;
  if v_saved.payload <> v_payload then raise exception 'Request ID already used for different order' using errcode = '22023'; end if;
  if v_saved.order_id is not null then v_order_id := v_saved.order_id;
  else
    for v_item in select value from jsonb_array_elements(p_lines) loop
      if jsonb_typeof(v_item) <> 'object' or not (v_item ? 'variant_id') or not (v_item ? 'quantity')
         or jsonb_typeof(v_item->'variant_id') <> 'string' or jsonb_typeof(v_item->'quantity') <> 'number'
         or (v_item - 'variant_id' - 'quantity') <> '{}'::jsonb
         or (v_item->>'quantity') !~ '^[1-9][0-9]{0,2}$' then
        raise exception 'Invalid order line' using errcode = '22023';
      end if;
      perform (v_item->>'variant_id')::uuid;
    end loop;
    if (select count(distinct (value->>'variant_id')::uuid) from jsonb_array_elements(p_lines)) <> v_count then
      raise exception 'Duplicate variant' using errcode = '22023';
    end if;
    -- Lock rows in stable order for a consistent snapshot; do not reserve or modify stock.
    for v_item in select value from jsonb_array_elements(p_lines) order by (value->>'variant_id')::uuid loop
      v_variant_id := (v_item->>'variant_id')::uuid; v_quantity := (v_item->>'quantity')::integer;
      select pv.id, pv.active, pv.currency, pv.stock_quantity, pv.made_to_order, p.status
        into v_variant from public.product_variants pv join public.products p on p.id = pv.product_id
        where pv.id = v_variant_id for share of pv, p;
      if not found or not v_variant.active or v_variant.status <> 'published' then
        raise exception 'Variant unavailable' using errcode = '22023';
      end if;
      if not v_variant.made_to_order and v_variant.stock_quantity < v_quantity then
        raise exception 'Insufficient inventory' using errcode = '22023';
      end if;
      if v_currency is null then v_currency := v_variant.currency;
      elsif v_currency <> v_variant.currency then raise exception 'Mixed currencies not supported' using errcode = '22023'; end if;
    end loop;
    v_order_id := gen_random_uuid();
    v_reference := 'P-' || upper(replace(v_order_id::text, '-', ''));
    insert into public.order_requests(id, reference, customer_name, customer_phone, delivery_address, notes)
      values(v_order_id, v_reference, trim(p_customer_name), trim(p_customer_phone), nullif(trim(p_delivery_address),''), nullif(trim(p_notes),''));
    for v_item in select value from jsonb_array_elements(p_lines) order by (value->>'variant_id')::uuid loop
      v_variant_id := (v_item->>'variant_id')::uuid; v_quantity := (v_item->>'quantity')::integer;
      select pv.id,pv.color,pv.size,pv.price_minor,pv.currency,p.name into v_variant
        from public.product_variants pv join public.products p on p.id = pv.product_id where pv.id = v_variant_id;
      insert into public.order_request_lines(order_request_id,variant_id,product_name,variant_label,quantity,unit_price_minor,currency)
        values(v_order_id,v_variant_id,v_variant.name,concat_ws(' / ',nullif(v_variant.color,''),nullif(v_variant.size,'')),v_quantity,v_variant.price_minor,v_variant.currency);
    end loop;
    update private.order_request_keys set order_id = v_order_id where request_id = p_request_id;
  end if;
  -- A controlled endpoint should whitelist and return only these non-PII fields.
  select jsonb_build_object('id', o.id, 'reference', o.reference, 'status', o.status,
    'lines', coalesce((select jsonb_agg(jsonb_build_object('product_name', l.product_name,
      'variant_label', l.variant_label, 'quantity', l.quantity, 'unit_price_minor', l.unit_price_minor::text,
      'currency', l.currency) order by l.id) from public.order_request_lines l where l.order_request_id = o.id), '[]'::jsonb))
    into v_result from public.order_requests o where o.id = v_order_id;
  return v_result;
end $$;
revoke all on function public.create_order_request(uuid,text,text,text,text,jsonb) from public, anon, authenticated, service_role;
grant execute on function public.create_order_request(uuid,text,text,text,text,jsonb) to service_role;

create function public.set_order_status(p_order_id uuid, p_expected_status text, p_status text)
returns uuid language plpgsql security definer set search_path = '' as $$
declare v_status text;
begin
  if auth.uid() is null or not private.is_store_admin() then raise exception 'Not authorized' using errcode = '42501'; end if;
  if p_order_id is null or p_expected_status is null or p_status is null then raise exception 'Invalid order status' using errcode = '22023'; end if;
  select status into v_status from public.order_requests where id = p_order_id for update;
  if not found then raise exception 'Order not found' using errcode = '22023'; end if;
  if p_status = v_status then return p_order_id; end if;
  if p_expected_status <> v_status then raise exception 'Order status changed; reload' using errcode = '40001'; end if;
  if not ((v_status = 'requested' and p_status in ('in_conversation','cancelled'))
    or (v_status = 'in_conversation' and p_status in ('confirmed','cancelled'))
    or (v_status = 'confirmed' and p_status in ('in_conversation','completed','cancelled'))) then
    raise exception 'Invalid order status transition' using errcode = '22023';
  end if;
  if p_status = 'completed' and not exists (select 1 from public.sales s where s.order_request_id = p_order_id and s.status = 'completed') then
    raise exception 'A completed linked sale is required' using errcode = '22023';
  end if;
  update public.order_requests set status = p_status where id = p_order_id;
  return p_order_id;
end $$;
revoke all on function public.set_order_status(uuid,text,text) from public, anon, authenticated, service_role;
grant execute on function public.set_order_status(uuid,text,text) to authenticated;
