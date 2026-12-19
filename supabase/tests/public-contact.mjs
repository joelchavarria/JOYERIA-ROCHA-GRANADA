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
  for (const file of ['202612190001_initial_store.sql', '202612190011_public_contact.sql']) await db.exec(await readFile(new URL('../migrations/' + file, import.meta.url), 'utf8'));
  await db.exec("insert into public.store_settings(id,business_name,whatsapp,payment_details) values (true,'Rocha','+505 8888 9999','Private transfer details'); set role anon;");
  assert.deepEqual((await db.query('select public.public_whatsapp() as contact')).rows, [{ contact: '+505 8888 9999' }]);
  await assert.rejects(db.query('select payment_details from public.store_settings'), /permission denied/);
  await db.exec('reset role; delete from public.store_settings; set role anon;');
  assert.equal((await db.query('select public.public_whatsapp() as contact')).rows[0].contact, null);
  console.log('Public contact exposes only WhatsApp, with private payment fields inaccessible: OK');
} finally { await db.close(); }
