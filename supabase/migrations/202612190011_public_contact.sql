-- Public contact is intentionally separate from the private store_settings row.
-- Never expose transfer details or other fields through this function.
create function public.public_whatsapp() returns text
language sql stable security definer set search_path = '' as $$
  select whatsapp from public.store_settings where id = true
$$;
revoke all on function public.public_whatsapp() from public;
grant execute on function public.public_whatsapp() to anon, authenticated;
