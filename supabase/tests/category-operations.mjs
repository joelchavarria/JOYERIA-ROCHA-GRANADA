import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { pathToFileURL } from 'node:url';
if (!process.env.PGLITE_MODULE) throw new Error('Set PGLITE_MODULE to the PGlite entry point');
const { PGlite } = await import(pathToFileURL(process.env.PGLITE_MODULE));
const db = new PGlite();
try {
  await db.exec(`create role anon; create role authenticated; create schema auth; create table auth.users(id uuid primary key);
    create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
    grant usage on schema auth to anon, authenticated; grant execute on function auth.uid() to anon, authenticated;`);
  for (const file of ['202612190001_initial_store.sql', '202612190008_categories.sql'])
    await db.exec(await readFile(new URL('../migrations/' + file, import.meta.url), 'utf8'));
  await db.exec(`insert into auth.users values ('00000000-0000-0000-0000-000000000001');
    insert into private.store_admins values ('00000000-0000-0000-0000-000000000001', now()); set role authenticated;`);
  const create = "select public.save_category('10000000-0000-0000-0000-000000000001', 'Anillos', 'anillos')";
  await assert.rejects(db.query(create), /Not authorized/);
  await db.exec("select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000001',false)");
  await db.query(create); await db.query(create);
  assert.equal((await db.query('select count(*)::int as n from public.categories')).rows[0].n, 1);
  await assert.rejects(db.query("select public.save_category('10000000-0000-0000-0000-000000000002', 'X', 'BAD')"), /Invalid category/);
  await db.exec('reset role; set role anon');
  await assert.rejects(db.query(create), /permission denied/);
  console.log('Category permissions, validation and retry: OK');
} finally { await db.close(); }
