-- Record payments independently from sale confirmation and inventory movements.
-- Apply in one transaction. Existing payment rows and read policies are retained.
alter table public.payments
  add column reference text,
  add column created_by uuid references auth.users(id) on delete set null;
alter table public.payments add constraint payments_reference_length
  check (reference is null or length(reference) <= 120);
create index payments_sale_status_idx on public.payments(sale_id, status);

-- Payments are written only through the authorized, balance-checked RPC.
revoke insert, update, delete, truncate, references, trigger on public.payments from public, anon, authenticated;

create function public.register_sale_payment(
  p_request_id uuid,
  p_sale_id uuid,
  p_amount_minor bigint,
  p_method text,
  p_reference text default null
) returns uuid language plpgsql security definer set search_path = '' as $$
declare
  v_actor uuid := auth.uid();
  v_reference text := nullif(trim(p_reference), '');
  v_payload jsonb;
  v_previous private.operation_requests%rowtype;
  v_sale public.sales%rowtype;
  v_line_count bigint;
  v_total numeric;
  v_paid numeric;
  v_payment uuid;
begin
  if v_actor is null or not private.is_store_admin() then
    raise exception 'Not authorized' using errcode = '42501';
  end if;
  if p_request_id is null or p_sale_id is null
     or p_amount_minor is null or p_amount_minor not between 1 and 1000000000000
     or p_method is null or p_method not in ('cash', 'bank_transfer')
     or length(v_reference) > 120 then
    raise exception 'Invalid payment' using errcode = '22023';
  end if;
  v_payload := jsonb_build_object('sale_id', p_sale_id, 'amount_minor', p_amount_minor,
                                 'method', p_method, 'reference', v_reference);
  insert into private.operation_requests(request_id, actor_id, operation, payload)
    values (p_request_id, v_actor, 'register_sale_payment', v_payload) on conflict do nothing;
  select * into v_previous from private.operation_requests where request_id = p_request_id for update;
  if v_previous.actor_id <> v_actor or v_previous.operation <> 'register_sale_payment' or v_previous.payload <> v_payload then
    raise exception 'Request ID already used for different operation' using errcode = '22023';
  end if;
  if v_previous.result_id is not null then return v_previous.result_id; end if;

  -- All payment attempts for one sale serialize on this parent row, even with distinct UUIDs.
  select * into v_sale from public.sales where id = p_sale_id for update;
  if not found then raise exception 'Sale not found' using errcode = '22023'; end if;
  if v_sale.status <> 'completed' then
    raise exception 'Payments require a completed sale' using errcode = '22023';
  end if;
  perform 1 from public.sale_lines where sale_id = p_sale_id order by id for share;
  select count(*), coalesce(sum(quantity::numeric * unit_price_minor::numeric), 0)
    into v_line_count, v_total from public.sale_lines where sale_id = p_sale_id;
  if v_line_count = 0 or v_total not between 1 and 1000000000000 then
    raise exception 'Invalid sale total' using errcode = '22023';
  end if;
  select coalesce(sum(amount_minor::numeric), 0) into v_paid
    from public.payments where sale_id = p_sale_id and status = 'recorded';
  if v_paid < 0 or v_paid > v_total then
    raise exception 'Invalid recorded payment balance' using errcode = '22023';
  end if;
  if p_amount_minor::numeric > v_total - v_paid then
    raise exception 'Payment exceeds remaining balance' using errcode = '22023';
  end if;
  insert into public.payments(sale_id, amount_minor, method, status, reference, created_by)
    values(p_sale_id, p_amount_minor, p_method, 'recorded', v_reference, v_actor)
    returning id into v_payment;
  update private.operation_requests set result_id = v_payment where request_id = p_request_id;
  return v_payment;
end $$;

revoke all on function public.register_sale_payment(uuid, uuid, bigint, text, text) from public, anon, authenticated, service_role;
grant execute on function public.register_sale_payment(uuid, uuid, bigint, text, text) to authenticated;
