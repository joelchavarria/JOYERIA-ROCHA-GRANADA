// Isolated PostgreSQL-compatible smoke test; never connect to production.
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { pathToFileURL } from 'node:url';
if (!process.env.PGLITE_MODULE) throw new Error('Set PGLITE_MODULE to the PGlite entry point');
const { PGlite } = await import(pathToFileURL(process.env.PGLITE_MODULE));
const db = new PGlite();
const admin = '00000000-0000-0000-0000-000000000001';
const other = '00000000-0000-0000-0000-000000000002';
const product = '10000000-0000-0000-0000-000000000001';
const product2 = '10000000-0000-0000-0000-000000000002';
const variant = '20000000-0000-0000-0000-000000000001';
const queryProduct = `select public.save_product('${product}','Anillo','anillo','Descripción','Oro',null,false) as id`;
const queryVariant = `select public.save_variant('${variant}','${product}',null,'Dorado','7',2500,'NIO',false,true) as id`;
try {
  await db.exec(`create role anon; create role authenticated; create schema auth;
    create table auth.users(id uuid primary key);
    create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
    grant usage on schema auth to anon, authenticated;
    grant execute on function auth.uid() to anon, authenticated;`);
  for (const file of ['202612190001_initial_store.sql','202612190002_admin_operations.sql','202612190003_catalog_operations.sql'])
    await db.exec(await readFile(new URL('../migrations/' + file, import.meta.url), 'utf8'));
  await db.exec(`insert into auth.users values ('${admin}'), ('${other}'); insert into private.store_admins(user_id) values ('${admin}'); set role anon;`);
  await assert.rejects(db.query(queryProduct), /permission denied/);
  await db.exec(`reset role; set role authenticated; select set_config('request.jwt.claim.sub','${other}',false);`);
  await assert.rejects(db.query(queryProduct), /Not authorized/);
  await db.exec(`select set_config('request.jwt.claim.sub','${admin}',false)`);
  assert.equal((await db.query(queryProduct)).rows[0].id, product);
  assert.equal((await db.query(queryProduct)).rows[0].id, product);
  assert.equal((await db.query(`select status from public.products where id='${product}'`)).rows[0].status, 'draft');
  assert.equal((await db.query(queryVariant)).rows[0].id, variant);
  assert.equal((await db.query(queryVariant)).rows[0].id, variant);
  await db.query(`select public.adjust_inventory('30000000-0000-0000-0000-000000000001','${variant}',5,'Entrada')`);
  await db.query(queryVariant);
  assert.equal((await db.query(`select stock_quantity from public.product_variants where id='${variant}'`)).rows[0].stock_quantity, 5);
  await db.query(`select public.save_product('${product2}','Otro','otro','',null,null,false)`);
  await assert.rejects(db.query(`select public.save_variant('${variant}','${product2}',null,'Azul','8',0,'NIO',false,true)`), /cannot be moved/);
  await assert.rejects(db.query(`select public.save_variant('20000000-0000-0000-0000-000000000002','${product}',null,' dorado ','7',0,'NIO',false,true)`), /unique constraint/);
  await assert.rejects(db.query(`select public.save_variant('20000000-0000-0000-0000-000000000003','${product}',null,'Azul','8',-1,'NIO',false,true)`), /Invalid variant/);
  await assert.rejects(db.query(`select public.save_product('10000000-0000-0000-0000-000000000003','x','../abc','',null,null,false)`), /Invalid product/);
  await assert.rejects(db.query(`update public.products set status='published' where id='${product}'`), /permission denied/);
  console.log('Catalog authorization, idempotent retry, variants and stock isolation: OK');
} finally { await db.close(); }
