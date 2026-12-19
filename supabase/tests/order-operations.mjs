// Disposable PGlite smoke test; Auth and service_role are simulated.
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { pathToFileURL } from 'node:url';
if (!process.env.PGLITE_MODULE) throw new Error('Set PGLITE_MODULE to the PGlite entry point');
const { PGlite } = await import(pathToFileURL(process.env.PGLITE_MODULE));
const db = new PGlite();
const admin = '00000000-0000-0000-0000-000000000001';
const other = '00000000-0000-0000-0000-000000000002';
const product = '10000000-0000-0000-0000-000000000001';
const variant = '20000000-0000-0000-0000-000000000001';
const req = '30000000-0000-0000-0000-000000000001';
const call = `select public.create_order_request('${req}','Cliente','+505 8111-1111','Dirección','', '[{"variant_id":"${variant}","quantity":2}]'::jsonb) as result`;
try {
  await db.exec(`create role anon; create role authenticated; create role service_role; create schema auth;
    create table auth.users(id uuid primary key);
    create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
    grant usage on schema auth to anon, authenticated;
    grant execute on function auth.uid() to anon, authenticated;`);
  for (const file of ['202612190001_initial_store.sql','202612190002_admin_operations.sql','202612190003_catalog_operations.sql','202612190004_order_operations.sql'])
    await db.exec(await readFile(new URL('../migrations/' + file, import.meta.url), 'utf8'));
  await db.exec(`insert into auth.users values ('${admin}'), ('${other}'); insert into private.store_admins(user_id) values ('${admin}');
    begin; insert into public.products(id,name,slug) values ('${product}','Anillo','anillo');
    insert into public.product_photos(product_id,storage_path,position) values ('${product}','producto.jpg',1);
    update public.products set status='published' where id='${product}'; commit;
    insert into public.product_variants(id,product_id,price_minor,currency,stock_quantity,color,size)
    values ('${variant}','${product}',2500,'NIO',5,'Dorado','7'); set role anon;`);
  await assert.rejects(db.query(call), /permission denied/);
  await db.exec('reset role; set role authenticated;');
  await assert.rejects(db.query(call), /permission denied/);
  await db.exec('reset role; set role service_role');
  const first = (await db.query(call)).rows[0].result;
  assert.equal((await db.query(call)).rows[0].result.id, first.id);
  assert.equal(first.status, 'requested'); assert.equal(first.lines[0].unit_price_minor, '2500');
  assert.equal(first.customer_name, undefined); assert.equal(first.lines[0].quantity, 2);
  await assert.rejects(db.query(call.replace('Cliente','Distinto')), /different order/);
  await assert.rejects(db.query(call.replace(req,'30000000-0000-0000-0000-000000000002').replace('"quantity":2','"quantity":9')), /Insufficient inventory/);
  await assert.rejects(db.query(call.replace(req,'30000000-0000-0000-0000-000000000003').replace('"quantity":2','"quantity":2,"price":1')), /Invalid order line/);
  await db.exec(`reset role; set role authenticated; select set_config('request.jwt.claim.sub','${other}',false);`);
  await assert.rejects(db.query(`select public.set_order_status('${first.id}','requested','in_conversation')`), /Not authorized/);
  await db.exec(`select set_config('request.jwt.claim.sub','${admin}',false);`);
  assert.equal((await db.query(`select stock_quantity from public.product_variants where id='${variant}'`)).rows[0].stock_quantity, 5);
  assert.equal((await db.query('select count(*)::int as n from public.order_requests')).rows[0].n, 1);
  await db.query(`select public.set_order_status('${first.id}','requested','in_conversation')`);
  await db.query(`select public.set_order_status('${first.id}','requested','in_conversation')`);
  await assert.rejects(db.query(`select public.set_order_status('${first.id}','requested','cancelled')`), /changed; reload/);
  await db.query(`select public.set_order_status('${first.id}','in_conversation','confirmed')`);
  await assert.rejects(db.query(`select public.set_order_status('${first.id}','confirmed','completed')`), /linked sale/);
  console.log('Order authorization, idempotency, snapshots, stock and status transitions: OK');
} finally { await db.close(); }
