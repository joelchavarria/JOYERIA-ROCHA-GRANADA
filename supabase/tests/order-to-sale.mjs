// Isolated PGlite smoke test: no real Supabase or concurrent sessions.
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { pathToFileURL } from 'node:url';
if (!process.env.PGLITE_MODULE) throw new Error('Set PGLITE_MODULE to the PGlite entry point');
const { PGlite } = await import(pathToFileURL(process.env.PGLITE_MODULE));
const db = new PGlite();
const admin='00000000-0000-0000-0000-000000000001', other='00000000-0000-0000-0000-000000000002';
const product='10000000-0000-0000-0000-000000000001', variant='20000000-0000-0000-0000-000000000001';
const orderKey='30000000-0000-0000-0000-000000000001', saleKey='30000000-0000-0000-0000-000000000002';
try {
  await db.exec(`create role anon; create role authenticated; create role service_role; create schema auth;
    create table auth.users(id uuid primary key);
    create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
    grant usage on schema auth to anon, authenticated; grant execute on function auth.uid() to anon, authenticated;`);
  for (const f of ['202612190001_initial_store.sql','202612190002_admin_operations.sql','202612190003_catalog_operations.sql','202612190004_order_operations.sql','202612190006_order_to_sale.sql'])
    await db.exec(await readFile(new URL('../migrations/'+f,import.meta.url),'utf8'));
  await db.exec(`insert into auth.users values ('${admin}'), ('${other}'); insert into private.store_admins(user_id) values ('${admin}');
    begin; insert into public.products(id,name,slug) values ('${product}','Anillo','anillo');
    insert into public.product_photos(product_id,storage_path,position) values ('${product}','photo.jpg',1);
    update public.products set status='published' where id='${product}'; commit;
    insert into public.product_variants(id,product_id,price_minor,currency,stock_quantity,color,size)
    values ('${variant}','${product}',2500,'NIO',5,'Dorado','7'); set role service_role;`);
  const order=(await db.query(`select public.create_order_request('${orderKey}','Cliente','+505 8111-1111','Dirección','', '[{"variant_id":"${variant}","quantity":2}]'::jsonb) as o`)).rows[0].o;
  await db.exec('reset role; set role anon');
  await assert.rejects(db.query(`select public.convert_order_to_sale('${saleKey}','${order.id}')`),/permission denied/);
  await db.exec(`reset role; set role authenticated; select set_config('request.jwt.claim.sub','${other}',false)`);
  await assert.rejects(db.query(`select public.convert_order_to_sale('${saleKey}','${order.id}')`),/Not authorized/);
  await db.exec(`select set_config('request.jwt.claim.sub','${admin}',false)`);
  await assert.rejects(db.query(`select public.convert_order_to_sale('${saleKey}','${order.id}')`),/must be confirmed/);
  await db.query(`select public.set_order_status('${order.id}','requested','in_conversation')`);
  await db.query(`select public.set_order_status('${order.id}','in_conversation','confirmed')`);
  // Neither requesting nor confirming the order is a stock reservation or a sale.
  assert.equal((await db.query(`select stock_quantity from public.product_variants where id='${variant}'`)).rows[0].stock_quantity,5);
  assert.equal((await db.query('select count(*)::int as n from public.inventory_movements')).rows[0].n,0);
  assert.equal((await db.query('select count(*)::int as n from public.sales')).rows[0].n,0);
  await db.query(`select public.save_variant('${variant}','${product}',null,'Dorado','7',9999,'NIO',false,true)`);
  const conversion=`select public.convert_order_to_sale('${saleKey}','${order.id}') as id`;
  const id=(await db.query(conversion)).rows[0].id;
  assert.equal((await db.query(conversion)).rows[0].id,id);
  assert.equal(Number((await db.query('select unit_price_minor from public.sale_lines')).rows[0].unit_price_minor),2500);
  assert.equal((await db.query(`select stock_quantity from public.product_variants where id='${variant}'`)).rows[0].stock_quantity,3);
  assert.equal((await db.query('select count(*)::int as n from public.inventory_movements')).rows[0].n,1);
  await assert.rejects(db.query(`select public.convert_order_to_sale('30000000-0000-0000-0000-000000000003','${order.id}')`),/already has a sale/);
  await db.query(`select public.set_order_status('${order.id}','confirmed','completed')`);
  assert.equal((await db.query(conversion)).rows[0].id,id);
  assert.equal((await db.query(`select stock_quantity from public.product_variants where id='${variant}'`)).rows[0].stock_quantity,3);
  assert.equal((await db.query('select count(*)::int as n from public.inventory_movements')).rows[0].n,1);
  await db.exec('reset role; set role service_role');
  const second=(await db.query(`select public.create_order_request('30000000-0000-0000-0000-000000000004','Cliente','+505 8111-1111',null,null,'[{"variant_id":"${variant}","quantity":3}]'::jsonb) as o`)).rows[0].o;
  await db.exec(`reset role; set role authenticated; select set_config('request.jwt.claim.sub','${admin}',false)`);
  await db.query(`select public.set_order_status('${second.id}','requested','in_conversation')`);
  await db.query(`select public.set_order_status('${second.id}','in_conversation','confirmed')`);
  // Reusing a successful operation ID for another order must not return or create a sale.
  await assert.rejects(db.query(`select public.convert_order_to_sale('${saleKey}','${second.id}')`),/different operation/);
  await db.query(`select public.adjust_inventory('30000000-0000-0000-0000-000000000005','${variant}',-1,'Venta externa')`);
  await assert.rejects(db.query(`select public.convert_order_to_sale('30000000-0000-0000-0000-000000000006','${second.id}')`),/Insufficient inventory/);
  assert.equal((await db.query('select count(*)::int as n from public.sales')).rows[0].n,1);
  assert.equal((await db.query(`select stock_quantity from public.product_variants where id='${variant}'`)).rows[0].stock_quantity,2);
  console.log('Order conversion authorization, snapshots, idempotency and rollback: OK');
} finally {await db.close();}
