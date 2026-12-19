// Disposable PGlite database with a minimal Auth stub; never point at production.
// Supply PGLITE_MODULE with the absolute path to the installed package entry point.
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { pathToFileURL } from 'node:url';

if (!process.env.PGLITE_MODULE) throw new Error('Set PGLITE_MODULE to the PGlite entry point');
const { PGlite } = await import(pathToFileURL(process.env.PGLITE_MODULE));
const db = new PGlite();
try {
  await db.exec(`
    create role anon; create role authenticated;
    create schema auth;
    create table auth.users (id uuid primary key);
    create function auth.uid() returns uuid language sql stable as
      $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
    grant usage on schema auth to anon, authenticated;
    grant execute on function auth.uid() to anon, authenticated;
  `);
  await db.exec(await readFile(new URL('../migrations/202612190001_initial_store.sql', import.meta.url), 'utf8'));
  await db.exec(`
    insert into auth.users values ('00000000-0000-0000-0000-000000000001');
    insert into private.store_admins(user_id) values ('00000000-0000-0000-0000-000000000001');
    insert into public.products(id, name, slug) values
      ('10000000-0000-0000-0000-000000000001', 'Draft', 'draft');
  `);
  await assert.rejects(db.exec(`update public.products set status='published' where slug='draft'`), /at least one/);
  await db.exec(`begin;
    insert into public.product_photos(product_id,storage_path,position)
      values ('10000000-0000-0000-0000-000000000001','photo.jpg',1);
    update public.products set status='published' where slug='draft';
    commit;`);
  await assert.rejects(db.exec(`delete from public.product_photos where storage_path='photo.jpg'`), /at least one/);
  await db.exec(`insert into public.product_photos(product_id,storage_path,position) values
    ('10000000-0000-0000-0000-000000000001','photo2.jpg',2),
    ('10000000-0000-0000-0000-000000000001','photo3.jpg',3),
    ('10000000-0000-0000-0000-000000000001','photo4.jpg',4);`);
  await assert.rejects(db.exec(`insert into public.product_photos(product_id,storage_path,position)
    values ('10000000-0000-0000-0000-000000000001','photo5.jpg',5)`), /check constraint/);
  await assert.rejects(db.exec(`insert into public.product_variants(product_id,price_minor,currency,stock_quantity)
    values ('10000000-0000-0000-0000-000000000001',100,'NIO',-1)`), /check constraint/);
  await db.exec(`insert into public.products(name,slug) values ('Private draft','private-draft');
    insert into public.order_requests(reference,customer_name,customer_phone)
      values ('R-1','Private customer','555');`);

  await db.exec('set role anon');
  assert.equal((await db.query('select count(*)::int as n from public.products')).rows[0].n, 1);
  await assert.rejects(db.query('select * from public.order_requests'), /permission denied/);
  await assert.rejects(db.exec("insert into public.products(name,slug) values ('x','x')"), /permission denied/);
  await db.exec('reset role; set role authenticated');
  assert.equal((await db.query('select count(*)::int as n from public.order_requests')).rows[0].n, 0);
  assert.equal((await db.query('select count(*)::int as n from public.products')).rows[0].n, 1);
  await db.exec("select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000001',false)");
  assert.equal((await db.query('select count(*)::int as n from public.order_requests')).rows[0].n, 1);
  assert.equal((await db.query('select count(*)::int as n from public.products')).rows[0].n, 2);
  await assert.rejects(db.exec("delete from public.order_requests"), /permission denied/);
  console.log('Isolated schema, photo constraints, role reads and denied writes: OK');
} finally { await db.close(); }
