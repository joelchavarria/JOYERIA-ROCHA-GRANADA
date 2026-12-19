-- Administrative operations only. Deploy after reviewing and testing on the target Supabase version.
-- All effects and the idempotency record are committed or rolled back together.
create table private.operation_requests (
  request_id uuid primary key,
  actor_id uuid not null references auth.users(id),
  operation text not null,
  payload jsonb not null,
  result_id uuid,
  created_at timestamptz not null default now()
);
revoke all on private.operation_requests from public, anon, authenticated;

create function public.adjust_inventory(p_request_id uuid, p_variant_id uuid, p_delta integer, p_reason text)
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  v_actor uuid := auth.uid(); v_payload jsonb; v_previous private.operation_requests%rowtype;
  v_movement uuid; v_stock integer;
begin
  if v_actor is null or not private.is_store_admin() then raise exception 'Not authorized' using errcode = '42501'; end if;
  if p_request_id is null or p_variant_id is null or p_delta is null or p_delta = 0
     or p_reason is null or length(trim(p_reason)) not between 1 and 500 then
    raise exception 'Invalid inventory movement' using errcode = '22023';
  end if;
  v_payload := jsonb_build_object('variant_id', p_variant_id, 'delta', p_delta, 'reason', trim(p_reason));
  insert into private.operation_requests(request_id, actor_id, operation, payload)
    values (p_request_id, v_actor, 'adjust_inventory', v_payload) on conflict do nothing;
  select * into v_previous from private.operation_requests where request_id = p_request_id for update;
  if v_previous.actor_id <> v_actor or v_previous.operation <> 'adjust_inventory' or v_previous.payload <> v_payload then
    raise exception 'Request ID already used for different operation' using errcode = '22023';
  end if;
  if v_previous.result_id is not null then return v_previous.result_id; end if;
  select stock_quantity into v_stock from public.product_variants where id = p_variant_id for update;
  if not found then raise exception 'Variant not found' using errcode = '22023'; end if;
  if v_stock::bigint + p_delta::bigint not between 0 and 2147483647 then
    raise exception 'Insufficient inventory or quantity too large' using errcode = '22023';
  end if;
  update public.product_variants set stock_quantity = (v_stock::bigint + p_delta::bigint)::integer where id = p_variant_id;
  insert into public.inventory_movements(variant_id, quantity_delta, reason, created_by)
    values(p_variant_id, p_delta, trim(p_reason), v_actor) returning id into v_movement;
  update private.operation_requests set result_id = v_movement where request_id = p_request_id;
  return v_movement;
end $$;
revoke all on function public.adjust_inventory(uuid, uuid, integer, text) from public, anon, authenticated;
grant execute on function public.adjust_inventory(uuid, uuid, integer, text) to authenticated;

create function public.register_quick_sale(p_request_id uuid, p_lines jsonb)
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  v_actor uuid := auth.uid(); v_previous private.operation_requests%rowtype;
  v_item jsonb; v_variant_id uuid; v_quantity integer; v_variant record;
  v_currency text; v_sale uuid; v_expected integer;
begin
  if v_actor is null or not private.is_store_admin() then raise exception 'Not authorized' using errcode = '42501'; end if;
  if p_request_id is null or p_lines is null or jsonb_typeof(p_lines) <> 'array' then
    raise exception 'Invalid sale' using errcode = '22023';
  end if;
  v_expected := jsonb_array_length(p_lines);
  if v_expected < 1 or v_expected > 100 then raise exception 'Invalid sale line count' using errcode = '22023'; end if;
  -- Stable identity requires retries to send the same payload, including line order.
  insert into private.operation_requests(request_id, actor_id, operation, payload)
    values(p_request_id, v_actor, 'quick_sale', p_lines) on conflict do nothing;
  select * into v_previous from private.operation_requests where request_id = p_request_id for update;
  if v_previous.actor_id <> v_actor or v_previous.operation <> 'quick_sale' or v_previous.payload <> p_lines then
    raise exception 'Request ID already used for different operation' using errcode = '22023';
  end if;
  if v_previous.result_id is not null then return v_previous.result_id; end if;
  -- Validate the JSON strictly and reject repeated variants. Lock in UUID order to prevent deadlocks.
  for v_item in select value from jsonb_array_elements(p_lines) loop
    if jsonb_typeof(v_item) <> 'object' or not (v_item ? 'variant_id') or not (v_item ? 'quantity')
       or jsonb_typeof(v_item->'variant_id') <> 'string' or jsonb_typeof(v_item->'quantity') <> 'number'
       or (v_item - 'variant_id' - 'quantity') <> '{}'::jsonb
       or (v_item->>'quantity') !~ '^[1-9][0-9]{0,5}$' then
      raise exception 'Invalid sale line' using errcode = '22023';
    end if;
    perform (v_item->>'variant_id')::uuid;
  end loop;
  if (select count(distinct (value->>'variant_id')::uuid) from jsonb_array_elements(p_lines)) <> v_expected then
    raise exception 'Duplicate variant' using errcode = '22023';
  end if;
  -- Lock, validate and snapshot authoritative data before writing sale.
  for v_item in select value from jsonb_array_elements(p_lines) order by (value->>'variant_id')::uuid loop
    v_variant_id := (v_item->>'variant_id')::uuid; v_quantity := (v_item->>'quantity')::integer;
    select pv.id, pv.stock_quantity, pv.price_minor, pv.currency, pv.color, pv.size, p.name, pv.active
      into v_variant from public.product_variants pv join public.products p on p.id = pv.product_id
      where pv.id = v_variant_id for update of pv;
    if not found or not v_variant.active then raise exception 'Variant unavailable' using errcode = '22023'; end if;
    if v_variant.stock_quantity < v_quantity then raise exception 'Insufficient inventory' using errcode = '22023'; end if;
    if v_currency is null then v_currency := v_variant.currency;
    elsif v_currency <> v_variant.currency then raise exception 'Mixed currencies not supported' using errcode = '22023'; end if;
  end loop;
  insert into public.sales(reference, currency) values ('V-' || p_request_id::text, v_currency) returning id into v_sale;
  for v_item in select value from jsonb_array_elements(p_lines) order by (value->>'variant_id')::uuid loop
    v_variant_id := (v_item->>'variant_id')::uuid; v_quantity := (v_item->>'quantity')::integer;
    select pv.id, pv.price_minor, pv.color, pv.size, p.name into v_variant
      from public.product_variants pv join public.products p on p.id = pv.product_id where pv.id = v_variant_id;
    insert into public.sale_lines(sale_id, variant_id, product_name, variant_label, quantity, unit_price_minor)
      values(v_sale, v_variant_id, v_variant.name, concat_ws(' / ', nullif(v_variant.color, ''), nullif(v_variant.size, '')), v_quantity, v_variant.price_minor);
    update public.product_variants set stock_quantity = stock_quantity - v_quantity where id = v_variant_id;
    insert into public.inventory_movements(variant_id, sale_id, quantity_delta, reason, created_by)
      values(v_variant_id, v_sale, -v_quantity, 'Venta rápida', v_actor);
  end loop;
  update private.operation_requests set result_id = v_sale where request_id = p_request_id;
  return v_sale;
end $$;
revoke all on function public.register_quick_sale(uuid, jsonb) from public, anon, authenticated;
grant execute on function public.register_quick_sale(uuid, jsonb) to authenticated;
