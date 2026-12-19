-- Store settings are mutable only through this administrator-checked function.
create function public.save_store_settings(p_business_name text, p_address text, p_whatsapp text, p_payment_details text)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null or not private.is_store_admin() then
    raise exception 'Not authorized' using errcode = '42501';
  end if;
  if p_business_name is null or length(trim(p_business_name)) not between 1 and 200
     or length(coalesce(p_address, '')) > 500 or length(coalesce(p_whatsapp, '')) > 40
     or length(coalesce(p_payment_details, '')) > 2000 then
    raise exception 'Invalid store settings' using errcode = '22023';
  end if;
  insert into public.store_settings(id, business_name, address, whatsapp, payment_details)
  values (true, trim(p_business_name), nullif(trim(p_address), ''), nullif(trim(p_whatsapp), ''), nullif(trim(p_payment_details), ''))
  on conflict (id) do update set business_name = excluded.business_name, address = excluded.address,
    whatsapp = excluded.whatsapp, payment_details = excluded.payment_details;
end $$;
revoke all on function public.save_store_settings(text, text, text, text) from public, anon, authenticated;
grant execute on function public.save_store_settings(text, text, text, text) to authenticated;
