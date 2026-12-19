// Disposable PGlite smoke test: Auth and Storage metadata are simulated.
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { pathToFileURL } from 'node:url';
if (!process.env.PGLITE_MODULE) throw new Error('Set PGLITE_MODULE to the PGlite entry point');
const { PGlite } = await import(pathToFileURL(process.env.PGLITE_MODULE));
const db=new PGlite();
const admin='00000000-0000-0000-0000-000000000001', other='00000000-0000-0000-0000-000000000002';
const product='10000000-0000-0000-0000-000000000001', otherProduct='10000000-0000-0000-0000-000000000002';
const paths=[1,2,3,4,5].map(n=>`products/${product}/20000000-0000-0000-0000-00000000000${n}.jpg`);
const foreign=`products/${otherProduct}/20000000-0000-0000-0000-000000000001.jpg`;
const arr=(xs)=>`array[${xs.map(x=>`'${x}'`).join(',')}]::text[]`;
const call=(expected,target)=>`select public.set_product_photos('${product}',${arr(expected)},${arr(target)})`;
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
  for (const f of ['202612190001_initial_store.sql','202612190005_product_photo_storage.sql','202612190007_photo_operations.sql'])
    await db.exec(await readFile(new URL('../migrations/'+f,import.meta.url),'utf8'));
  await db.exec(`insert into auth.users values ('${admin}'),('${other}'); insert into private.store_admins(user_id) values ('${admin}');
    insert into public.products(id,name,slug) values ('${product}','Anillo','anillo'),('${otherProduct}','Otro','otro');
    insert into storage.objects(bucket_id,name) values ${[...paths.slice(0,4),foreign].map(p=>`('product-photos','${p}')`).join(',')}; set role anon;`);
  await assert.rejects(db.query(call([], [paths[0]])),/permission denied/);
  await db.exec(`reset role; set role authenticated; select set_config('request.jwt.claim.sub','${other}',false)`);
  await assert.rejects(db.query(call([], [paths[0]])),/Not authorized/);
  await db.exec(`select set_config('request.jwt.claim.sub','${admin}',false)`);
  await assert.rejects(db.query(`select public.set_product_publication('${product}','draft',true)`),/at least one photo/);
  await assert.rejects(db.query(call([], [foreign])),/Invalid photo path/);
  await assert.rejects(db.query(call([], [paths[4]])),/does not exist/);
  await assert.rejects(db.query(call([], [paths[0],paths[0]])),/Invalid photo list/);
  await assert.rejects(db.query(call([], paths)),/Invalid photo list/);
  await db.query(call([],paths.slice(0,3)));
  const before=await db.query(`select id,storage_path from public.product_photos where product_id='${product}' order by position`);
  const reordered=[paths[2],paths[0],paths[1]];
  await db.query(call(paths.slice(0,3),reordered));
  const after=await db.query(`select id,storage_path from public.product_photos where product_id='${product}' order by position`);
  assert.deepEqual(after.rows.map(x=>x.storage_path),reordered);
  assert.deepEqual(new Set(after.rows.map(x=>x.id)),new Set(before.rows.map(x=>x.id)));
  await db.query(call(paths.slice(0,3),reordered)); // retry, no mutation
  await assert.rejects(db.query(call([], [paths[0]])),/changed; reload/);
  await db.query(`select public.set_product_publication('${product}','draft',true)`);
  await db.query(`select public.set_product_publication('${product}','draft',true)`);
  await assert.rejects(db.query(call(reordered, [])),/requires at least one photo/);
  await db.query(call(reordered,[paths[0]]));
  assert.equal((await db.query(`delete from storage.objects where name='${paths[1]}' returning name`)).rows.length,0);
  await db.query(`select public.set_product_publication('${product}','published',false)`);
  await db.query(call([paths[0]],[]));
  assert.equal((await db.query(`select count(*)::int as n from public.product_photos where product_id='${product}'`)).rows[0].n,0);
  console.log('Photo RPC authorization, references, ordering, publication and deletion restriction: OK');
} finally {await db.close();}
