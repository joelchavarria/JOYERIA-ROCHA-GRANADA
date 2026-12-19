// Disposable integration test: Auth and Storage are simulated, not a live Supabase instance.
import assert from 'node:assert/strict';
import { readFile, readdir } from 'node:fs/promises';
import { pathToFileURL } from 'node:url';

if (!process.env.PGLITE_MODULE) throw new Error('Set PGLITE_MODULE to the PGlite entry point');
const { PGlite } = await import(pathToFileURL(process.env.PGLITE_MODULE));
const db = new PGlite();
const admin = '00000000-0000-0000-0000-000000000001';
const category = '10000000-0000-0000-0000-000000000001';
const product = '20000000-0000-0000-0000-000000000001';
const variant = '30000000-0000-0000-0000-000000000001';
const photo = `products/${product}/40000000-0000-0000-0000-000000000001.jpg`;
const request = '50000000-0000-0000-0000-000000000001';
const movement = '60000000-0000-0000-0000-000000000001';
const sale = '70000000-0000-0000-0000-000000000001';

try {
  await db.exec(`create role anon; create role authenticated; create role service_role; create schema auth;
    create table auth.users(id uuid primary key);
    create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
    grant usage on schema auth to anon, authenticated; grant execute on function auth.uid() to anon, authenticated;
    create schema storage;
    create table storage.buckets(id text primary key,name text,public boolean,file_size_limit bigint,allowed_mime_types text[]);
    create table storage.objects(id uuid primary key default gen_random_uuid(),bucket_id text,name text);
    alter table storage.objects enable row level security; grant usage on schema storage to anon,authenticated;
    grant select,insert,delete on storage.objects to anon,authenticated;`);
  const migrationDir = new URL('../migrations/', import.meta.url);
  for (const file of (await readdir(migrationDir)).filter(file => file.endsWith('.sql')).sort()) {
    await db.exec(await readFile(new URL(file, migrationDir), 'utf8'));
  }
  await db.exec(`insert into auth.users values ('${admin}'); insert into private.store_admins(user_id) values ('${admin}');
    set role authenticated; select set_config('request.jwt.claim.sub','${admin}',false)`);
  await db.query(`select public.save_store_settings('Joyería Rocha','Granada','+505 8111 1111','Transferencia')`);
  await db.query(`select public.save_category('${category}','Anillos','anillos')`);
  await db.query(`select public.save_product('${product}','Anillo','anillo','Pieza de prueba',null,'${category}',false)`);
  await db.query(`select public.save_variant('${variant}','${product}',null,'Dorado','7',2500,'NIO',false,true)`);
  await db.query(`select public.adjust_inventory('${movement}','${variant}',5,'Inventario inicial')`);
  // Storage insert simulates its metadata only; it does not exercise HTTP upload or image bytes.
  await db.query(`insert into storage.objects(bucket_id,name) values ('product-photos','${photo}')`);
  await db.query(`select public.set_product_photos('${product}',array[]::text[],array['${photo}'])`);
  await db.query(`select public.set_product_publication('${product}','draft',true)`);
  await db.exec('reset role; set role anon');
  assert.equal((await db.query(`select count(*)::int as n from public.products where id='${product}'`)).rows[0].n, 1);
  assert.equal((await db.query(`select count(*)::int as n from storage.objects where name='${photo}'`)).rows[0].n, 1);
  await assert.rejects(db.query('select count(*) from public.order_requests'), /permission denied/);
  await db.exec('reset role; set role service_role');
  const create = `select public.create_order_request('${request}','Cliente de prueba','+505 8111 1111','Granada',null,'[{"variant_id":"${variant}","quantity":2}]'::jsonb) as result`;
  const order = (await db.query(create)).rows[0].result;
  assert.equal((await db.query(create)).rows[0].result.id, order.id);
  await db.exec(`reset role; set role authenticated; select set_config('request.jwt.claim.sub','${admin}',false)`);
  assert.equal((await db.query('select customer_name from public.order_requests')).rows[0].customer_name, 'Cliente de prueba');
  await db.query(`select public.set_order_status('${order.id}','requested','in_conversation')`);
  await db.query(`select public.set_order_status('${order.id}','in_conversation','confirmed')`);
  const saleId = (await db.query(`select public.convert_order_to_sale('${sale}','${order.id}') as id`)).rows[0].id;
  await db.query(`select public.set_order_status('${order.id}','confirmed','completed')`);
  assert.equal((await db.query(`select stock_quantity from public.product_variants where id='${variant}'`)).rows[0].stock_quantity, 3);
  assert.equal((await db.query(`select count(*)::int as n from public.inventory_movements`)).rows[0].n, 2);
  const line = (await db.query(`select l.quantity,l.unit_price_minor,s.currency from public.sale_lines l join public.sales s on s.id=l.sale_id where l.sale_id='${saleId}'`)).rows[0];
  assert.deepEqual([line.quantity, Number(line.unit_price_minor), line.currency], [2, 2500, 'NIO']);
  assert.equal((await db.query('select business_name from public.store_settings')).rows[0].business_name, 'Joyería Rocha');
  console.log('Simulated store workflow: product, photo metadata, inventory, order, sale and receipt data OK');
} finally { await db.close(); }
