-- Publish only the customer-facing address; payment details remain private.
create function public.public_store_address() returns text
language sql stable security definer set search_path = '' as $$
  select address from public.store_settings where id = true
$$;
revoke all on function public.public_store_address() from public;
grant execute on function public.public_store_address() to anon, authenticated;
