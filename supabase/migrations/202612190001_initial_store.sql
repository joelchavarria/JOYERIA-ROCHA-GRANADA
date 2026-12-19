-- Initial, deliberately read-only client surface. Apply with a privileged migration role.
-- Privileged mutation workflows (sales, inventory and public requests) are not implemented.
create schema if not exists private;
revoke all on schema private from public, anon, authenticated;
grant usage on schema private to authenticated;

create table private.store_admins (
  user_id uuid primary key references auth.users(id) on delete cascade,
  created_at timestamptz not null default now()
);
revoke all on private.store_admins from public, anon, authenticated;

create function private.is_store_admin() returns boolean
language sql stable security definer set search_path = ''
as $$ select exists (select 1 from private.store_admins where user_id = auth.uid()) $$;
revoke all on function private.is_store_admin() from public, anon, authenticated;
grant execute on function private.is_store_admin() to authenticated;

create table public.categories (
  id uuid primary key default gen_random_uuid(),
  name text not null check (length(trim(name)) between 1 and 120),
  slug text not null unique,
  sort_order integer not null default 0
);
create table public.products (
  id uuid primary key default gen_random_uuid(),
  category_id uuid references public.categories(id) on delete set null,
  name text not null check (length(trim(name)) between 1 and 200),
  slug text not null unique,
  description text not null default '',
  material text,
  status text not null default 'draft' check (status in ('draft', 'published', 'archived')),
  featured boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create table public.product_photos (
  id uuid primary key default gen_random_uuid(),
  product_id uuid not null references public.products(id) on delete cascade,
  storage_path text not null unique check (length(trim(storage_path)) > 0),
  position smallint not null check (position between 1 and 4),
  unique (product_id, position)
);
create table public.product_variants (
  id uuid primary key default gen_random_uuid(),
  product_id uuid not null references public.products(id) on delete restrict,
  sku text unique,
  color text,
  size text,
  price_minor bigint not null check (price_minor >= 0),
  currency text not null check (currency ~ '^[A-Z]{3}$'),
  stock_quantity integer not null default 0 check (stock_quantity >= 0),
  made_to_order boolean not null default false,
  active boolean not null default true,
  created_at timestamptz not null default now()
);
create index product_variants_product_idx on public.product_variants(product_id);

-- Serialize photo changes per product. This makes the deferred count check safe
-- against two concurrent transactions adding/removing photos for one product.
create function private.lock_photo_product() returns trigger language plpgsql
set search_path = '' as $$
begin
  if tg_op = 'UPDATE' and new.product_id <> old.product_id then
    raise exception 'Moving a photo between products is not supported';
  end if;
  if tg_op = 'DELETE' then
    perform 1 from public.products where id = old.product_id for update;
    return old;
  end if;
  perform 1 from public.products where id = new.product_id for update;
  return new;
end $$;
create trigger photo_product_lock before insert or update or delete on public.product_photos
for each row execute function private.lock_photo_product();

create function private.check_photo_count() returns trigger language plpgsql
set search_path = '' as $$
declare target_id uuid; photo_count integer; product_status text;
begin
  if tg_table_name = 'products' then
    target_id := new.id;
  elsif tg_op = 'DELETE' then
    target_id := old.product_id;
  else
    target_id := new.product_id;
  end if;
  select p.status into product_status from public.products p where p.id = target_id;
  if not found then return null; end if;
  select count(*) into photo_count from public.product_photos where product_id = target_id;
  if photo_count > 4 or (product_status = 'published' and photo_count < 1) then
    raise exception 'A product may have at most four photos and a published product must have at least one';
  end if;
  return null;
end $$;
create constraint trigger product_photo_count after insert or update on public.products
deferrable initially deferred for each row execute function private.check_photo_count();
create constraint trigger photo_count_after_change after insert or update or delete on public.product_photos
deferrable initially deferred for each row execute function private.check_photo_count();

create table public.order_requests (
  id uuid primary key default gen_random_uuid(),
  reference text not null unique,
  customer_name text not null,
  customer_phone text not null,
  delivery_address text,
  notes text,
  status text not null default 'requested' check (status in ('requested','in_conversation','confirmed','completed','cancelled')),
  created_at timestamptz not null default now()
);
create table public.order_request_lines (
  id uuid primary key default gen_random_uuid(),
  order_request_id uuid not null references public.order_requests(id) on delete cascade,
  variant_id uuid references public.product_variants(id) on delete set null,
  product_name text not null,
  variant_label text not null default '',
  quantity integer not null check (quantity > 0),
  unit_price_minor bigint not null check (unit_price_minor >= 0),
  currency text not null check (currency ~ '^[A-Z]{3}$')
);
create index order_request_lines_order_idx on public.order_request_lines(order_request_id);
create table public.sales (
  id uuid primary key default gen_random_uuid(),
  reference text not null unique,
  order_request_id uuid unique references public.order_requests(id) on delete restrict,
  customer_name text,
  customer_phone text,
  delivery_address text,
  status text not null default 'completed' check (status in ('completed','cancelled')),
  currency text not null check (currency ~ '^[A-Z]{3}$'),
  created_at timestamptz not null default now()
);
create table public.sale_lines (
  id uuid primary key default gen_random_uuid(),
  sale_id uuid not null references public.sales(id) on delete restrict,
  variant_id uuid references public.product_variants(id) on delete set null,
  product_name text not null,
  variant_label text not null default '',
  quantity integer not null check (quantity > 0),
  unit_price_minor bigint not null check (unit_price_minor >= 0)
);
create index sale_lines_sale_idx on public.sale_lines(sale_id);
create table public.inventory_movements (
  id uuid primary key default gen_random_uuid(),
  variant_id uuid not null references public.product_variants(id) on delete restrict,
  sale_id uuid references public.sales(id) on delete restrict,
  quantity_delta integer not null check (quantity_delta <> 0),
  reason text not null check (length(trim(reason)) > 0),
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now()
);
create index inventory_movements_variant_idx on public.inventory_movements(variant_id, created_at desc);
create table public.payments (
  id uuid primary key default gen_random_uuid(),
  sale_id uuid not null references public.sales(id) on delete restrict,
  amount_minor bigint not null check (amount_minor > 0),
  method text not null,
  status text not null default 'recorded' check (status in ('recorded','cancelled')),
  created_at timestamptz not null default now()
);
create table public.store_settings (
  id boolean primary key default true check (id),
  business_name text not null,
  logo_path text,
  address text,
  whatsapp text,
  payment_details text
);

-- Do not depend on Supabase's default schema/table grants.
revoke all on public.categories, public.products, public.product_photos, public.product_variants,
  public.order_requests, public.order_request_lines, public.sales, public.sale_lines,
  public.inventory_movements, public.payments, public.store_settings from public, anon, authenticated;
grant select on public.categories, public.products, public.product_photos, public.product_variants to anon, authenticated;
grant select on public.order_requests, public.order_request_lines, public.sales, public.sale_lines, public.inventory_movements, public.payments, public.store_settings to authenticated;

alter table public.categories enable row level security;
alter table public.products enable row level security;
alter table public.product_photos enable row level security;
alter table public.product_variants enable row level security;
alter table public.order_requests enable row level security;
alter table public.order_request_lines enable row level security;
alter table public.sales enable row level security;
alter table public.sale_lines enable row level security;
alter table public.inventory_movements enable row level security;
alter table public.payments enable row level security;
alter table public.store_settings enable row level security;

create policy categories_public_read on public.categories for select to anon, authenticated using (true);
create policy products_public_read on public.products for select to anon, authenticated using (status = 'published');
create policy products_admin_read on public.products for select to authenticated using (private.is_store_admin());
create policy photos_public_read on public.product_photos for select to anon, authenticated using (exists (select 1 from public.products p where p.id = product_id and p.status = 'published'));
create policy photos_admin_read on public.product_photos for select to authenticated using (private.is_store_admin());
create policy variants_public_read on public.product_variants for select to anon, authenticated using (active and exists (select 1 from public.products p where p.id = product_id and p.status = 'published'));
create policy variants_admin_read on public.product_variants for select to authenticated using (private.is_store_admin());
create policy orders_admin_read on public.order_requests for select to authenticated using (private.is_store_admin());
create policy order_lines_admin_read on public.order_request_lines for select to authenticated using (private.is_store_admin());
create policy sales_admin_read on public.sales for select to authenticated using (private.is_store_admin());
create policy sale_lines_admin_read on public.sale_lines for select to authenticated using (private.is_store_admin());
create policy inventory_admin_read on public.inventory_movements for select to authenticated using (private.is_store_admin());
create policy payments_admin_read on public.payments for select to authenticated using (private.is_store_admin());
create policy settings_admin_read on public.store_settings for select to authenticated using (private.is_store_admin());
