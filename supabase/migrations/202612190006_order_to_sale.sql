-- Convert one confirmed request into one sale in a single transaction.
-- Only authenticated store administrators can execute this RPC.
create function public.convert_order_to_sale(p_request_id uuid, p_order_id uuid)
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  v_actor uuid := auth.uid(); v_payload jsonb; v_previous private.operation_requests%rowtype;
  v_order public.order_requests%rowtype; v_line record; v_variant record;
  v_currency text; v_sale uuid; v_count integer;
begin
  if v_actor is null or not private.is_store_admin() then raise exception 'Not authorized' using errcode = '42501'; end if;
  if p_request_id is null or p_order_id is null then raise exception 'Invalid request' using errcode = '22023'; end if;
  v_payload := jsonb_build_object('order_id', p_order_id);
  insert into private.operation_requests(request_id,actor_id,operation,payload)
    values (p_request_id,v_actor,'convert_order_to_sale',v_payload) on conflict do nothing;
  select * into v_previous from private.operation_requests where request_id = p_request_id for update;
  if v_previous.actor_id <> v_actor or v_previous.operation <> 'convert_order_to_sale' or v_previous.payload <> v_payload then
    raise exception 'Request ID already used for different operation' using errcode = '22023';
  end if;
  if v_previous.result_id is not null then return v_previous.result_id; end if;
  -- Lock the parent before checking status or existing sale so competing conversions serialize.
  select * into v_order from public.order_requests where id = p_order_id for update;
  if not found then raise exception 'Order not found' using errcode = '22023'; end if;
  if v_order.status <> 'confirmed' then raise exception 'Order must be confirmed' using errcode = '22023'; end if;
  if exists (select 1 from public.sales where order_request_id = p_order_id) then
    raise exception 'Order already has a sale' using errcode = '22023';
  end if;
  -- Lock snapshot rows, then variant rows in deterministic order.
  perform 1 from public.order_request_lines where order_request_id = p_order_id order by id for share;
  select count(*) into v_count from public.order_request_lines where order_request_id = p_order_id;
  if v_count not between 1 and 50 then raise exception 'Invalid order lines' using errcode = '22023'; end if;
  if exists (select 1 from public.order_request_lines where order_request_id = p_order_id and variant_id is null)
    or (select count(distinct variant_id) from public.order_request_lines where order_request_id = p_order_id) <> v_count then
    raise exception 'Order variants missing or duplicated' using errcode = '22023';
  end if;
  if (select count(distinct currency) from public.order_request_lines where order_request_id = p_order_id) <> 1 then
    raise exception 'Mixed currencies not supported' using errcode = '22023';
  end if;
  select currency into v_currency from public.order_request_lines where order_request_id = p_order_id limit 1;
  for v_line in select * from public.order_request_lines where order_request_id = p_order_id order by variant_id loop
    select id, stock_quantity, active into v_variant from public.product_variants where id = v_line.variant_id for update;
    if not found or not v_variant.active then raise exception 'Variant unavailable' using errcode = '22023'; end if;
    if v_line.quantity < 1 or v_line.quantity > 999 or v_variant.stock_quantity < v_line.quantity then
      raise exception 'Insufficient inventory' using errcode = '22023';
    end if;
  end loop;
  insert into public.sales(reference,order_request_id,customer_name,customer_phone,delivery_address,currency)
    values ('V-' || p_request_id::text,p_order_id,v_order.customer_name,v_order.customer_phone,v_order.delivery_address,v_currency)
    returning id into v_sale;
  for v_line in select * from public.order_request_lines where order_request_id = p_order_id order by variant_id loop
    insert into public.sale_lines(sale_id,variant_id,product_name,variant_label,quantity,unit_price_minor)
      values(v_sale,v_line.variant_id,v_line.product_name,v_line.variant_label,v_line.quantity,v_line.unit_price_minor);
    update public.product_variants set stock_quantity = stock_quantity - v_line.quantity where id = v_line.variant_id;
    insert into public.inventory_movements(variant_id,sale_id,quantity_delta,reason,created_by)
      values(v_line.variant_id,v_sale,-v_line.quantity,'Venta de pedido',v_actor);
  end loop;
  update private.operation_requests set result_id = v_sale where request_id = p_request_id;
  return v_sale;
end $$;
revoke all on function public.convert_order_to_sale(uuid,uuid) from public, anon, authenticated, service_role;
grant execute on function public.convert_order_to_sale(uuid,uuid) to authenticated;
