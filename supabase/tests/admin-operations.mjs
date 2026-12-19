// Isolated PostgreSQL-compatible smoke test; never connect to production.
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { pathToFileURL } from 'node:url';
if (!process.env.PGLITE_MODULE) throw new Error('Set PGLITE_MODULE to the PGlite entry point');
const { PGlite } = await import(pathToFileURL(process.env.PGLITE_MODULE));
const db = new PGlite();
const admin = '00000000-0000-0000-0000-000000000001';
const other = '00000000-0000-0000-0000-000000000002';
const variant = '20000000-0000-0000-0000-000000000001';
try {
  await db.exec(`create role anon; create role authenticated; create schema auth;
    create table auth.users(id uuid primary key);
    create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
    grant usage on schema auth to anon, authenticated;
    grant execute on function auth.uid() to anon, authenticated;`);
  for (const file of ['202612190001_initial_store.sql','202612190002_admin_operations.sql'])
    await db.exec(await readFile(new URL('../migrations/' + file, import.meta.url), 'utf8'));
  await db.exec(`insert into auth.users values ('${admin}'), ('${other}');
    insert into private.store_admins(user_id) values ('${admin}');
    insert into public.products(id,name,slug) values ('10000000-0000-0000-0000-000000000001','Anillo','anillo');
    insert into public.product_variants(id,product_id,price_minor,currency,stock_quantity,color,size)
    values ('${variant}','10000000-0000-0000-0000-000000000001',2500,'NIO',5,'Dorado','7');`);
  await db.exec('set role anon');
  await assert.rejects(db.query(`select public.adjust_inventory('30000000-0000-0000-0000-000000000001','${variant}',1,'Entrada')`), /permission denied/);
  await db.exec(`reset role; set role authenticated; select set_config('request.jwt.claim.sub','${other}',false);`);
  await assert.rejects(db.query(`select public.adjust_inventory('30000000-0000-0000-0000-000000000001','${variant}',1,'Entrada')`), /Not authorized/);
  await db.exec(`select set_config('request.jwt.claim.sub','${admin}',false)`);
  const adjustment = `select public.adjust_inventory('30000000-0000-0000-0000-000000000001','${variant}',2,'Entrada') as id`;
  const first = (await db.query(adjustment)).rows[0].id;
  assert.equal((await db.query(adjustment)).rows[0].id, first);
  await assert.rejects(db.query(`select public.adjust_inventory('30000000-0000-0000-0000-000000000001','${variant}',3,'Entrada')`), /different operation/);
  const sale = `select public.register_quick_sale('30000000-0000-0000-0000-000000000002','[{"variant_id":"${variant}","quantity":2}]'::jsonb) as id`;
  const saleId = (await db.query(sale)).rows[0].id;
  assert.equal((await db.query(sale)).rows[0].id, saleId);
  const details = await db.query('select quantity, unit_price_minor from public.sale_lines');
  assert.equal(details.rows[0].quantity, 2); assert.equal(Number(details.rows[0].unit_price_minor), 2500);
  await assert.rejects(db.query(`select public.register_quick_sale('30000000-0000-0000-0000-000000000003','[{"variant_id":"${variant}","quantity":99}]'::jsonb)`), /Insufficient inventory/);
  await assert.rejects(db.query(`select public.register_quick_sale('30000000-0000-0000-0000-000000000004','[{"variant_id":"${variant}","quantity":1,"price":1}]'::jsonb)`), /Invalid sale line/);
  assert.equal((await db.query(`select stock_quantity from public.product_variants where id='${variant}'`)).rows[0].stock_quantity, 5);
  assert.equal((await db.query('select count(*)::int as n from public.inventory_movements')).rows[0].n, 2);
  assert.equal((await db.query('select count(*)::int as n from public.sales')).rows[0].n, 1);
  console.log('Admin authorization, idempotency, inventory and sale rollback: OK');
} finally { await db.close(); }
