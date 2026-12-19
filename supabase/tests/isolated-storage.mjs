// Disposable PostgreSQL-compatible database; Storage/Auth are minimal stubs.
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { pathToFileURL } from 'node:url';

if (!process.env.PGLITE_MODULE) throw new Error('Set PGLITE_MODULE to the PGlite entry point');
const { PGlite } = await import(pathToFileURL(process.env.PGLITE_MODULE));
const db = new PGlite();
const product = '10000000-0000-0000-0000-000000000001';
const draft = '10000000-0000-0000-0000-000000000002';
const photo = '20000000-0000-0000-0000-000000000001';
const path = `products/${product}/${photo}.jpg`;
const hidden = `products/${draft}/${photo}.jpg`;
try {
  await db.exec(`
    create role anon; create role authenticated;
    create schema auth; create table auth.users (id uuid primary key);
    create function auth.uid() returns uuid language sql stable as
      $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
    grant usage on schema auth to anon, authenticated;
    grant execute on function auth.uid() to anon, authenticated;
    create schema storage;
    create table storage.buckets(id text primary key, name text, public boolean, file_size_limit bigint, allowed_mime_types text[]);
    create table storage.objects(id uuid primary key default gen_random_uuid(), bucket_id text, name text);
    alter table storage.objects enable row level security;
    grant usage on schema storage to anon, authenticated;
    grant select, insert, update, delete on storage.objects to anon, authenticated;
  `);
  for (const file of ['202612190001_initial_store.sql','202612190005_product_photo_storage.sql']) {
    await db.exec(await readFile(new URL(`../migrations/${file}`, import.meta.url), 'utf8'));
  }
  await db.exec(`
    insert into auth.users values ('00000000-0000-0000-0000-000000000001');
    insert into private.store_admins values ('00000000-0000-0000-0000-000000000001',now());
    begin;
    insert into public.products(id,name,slug,status) values ('${product}','Published','published','published');
    insert into public.product_photos(product_id,storage_path,position) values ('${product}','${path}',1);
    commit;
    insert into public.products(id,name,slug) values ('${draft}','Draft','draft');
    insert into public.product_photos(product_id,storage_path,position) values ('${draft}','${hidden}',1);
    insert into storage.objects(bucket_id,name) values ('product-photos','${path}'),('product-photos','${hidden}'),('elsewhere','${path}');
  `);
  await assert.rejects(db.exec(`insert into public.product_photos(product_id,storage_path,position)
    values ('${product}','${hidden}',2)`), /product_photo_storage_path_check/);
  await db.exec('set role anon');
  assert.deepEqual((await db.query('select name from storage.objects')).rows, [{name:path}]);
  await assert.rejects(db.exec(`insert into storage.objects(bucket_id,name) values ('product-photos','x')`), /row-level security/);
  await db.exec('reset role; set role authenticated');
  assert.deepEqual((await db.query('select name from storage.objects')).rows, [{name:path}]);
  await db.exec("select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000001',false)");
  assert.equal((await db.query('select count(*)::int as n from storage.objects')).rows[0].n, 2);
  await assert.rejects(db.exec(`insert into storage.objects(bucket_id,name) values ('product-photos','bad.jpg')`), /row-level security/);
  const staged = `products/${draft}/20000000-0000-0000-0000-000000000002.webp`;
  await db.exec(`insert into storage.objects(bucket_id,name) values ('product-photos','${staged}')`);
  assert.equal((await db.query(`delete from storage.objects where name='${hidden}' returning name`)).rows.length, 0);
  assert.equal((await db.query(`delete from storage.objects where name='${staged}' returning name`)).rows.length, 1);
  assert.equal((await db.query(`update storage.objects set name='x' where name='${path}' returning name`)).rows.length, 0);
  console.log('Isolated Storage policies and registered path checks: OK');
} finally { await db.close(); }
