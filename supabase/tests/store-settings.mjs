// Isolated PostgreSQL-compatible test; never connect to production.
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { pathToFileURL } from 'node:url';
if (!process.env.PGLITE_MODULE) throw new Error('Set PGLITE_MODULE to the PGlite entry point');
const { PGlite } = await import(pathToFileURL(process.env.PGLITE_MODULE));
const db = new PGlite();
const admin = '00000000-0000-0000-0000-000000000001';
const other = '00000000-0000-0000-0000-000000000002';
try {
  await db.exec(`create role anon; create role authenticated; create schema auth;
    create table auth.users(id uuid primary key);
    create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
    grant usage on schema auth to anon, authenticated;
    grant execute on function auth.uid() to anon, authenticated;`);
  for (const file of ['202612190001_initial_store.sql', '202612190010_store_settings.sql'])
    await db.exec(await readFile(new URL('../migrations/' + file, import.meta.url), 'utf8'));
  await db.exec(`insert into auth.users values ('${admin}'), ('${other}'); insert into private.store_admins(user_id) values ('${admin}'); set role anon;`);
  await assert.rejects(db.query("select public.save_store_settings('Tienda',null,null,null)"), /permission denied/);
  await db.exec(`reset role; set role authenticated; select set_config('request.jwt.claim.sub','${other}',false)`);
  await assert.rejects(db.query("select public.save_store_settings('Tienda',null,null,null)"), /Not authorized/);
  await db.exec(`select set_config('request.jwt.claim.sub','${admin}',false)`);
  await assert.rejects(db.query("select public.save_store_settings('  ',null,null,null)"), /Invalid store settings/);
  await db.query("select public.save_store_settings(' Joyería Rocha ',' Granada ','50512345678','Banco 123')");
  const result = await db.query('select business_name,address,whatsapp,payment_details from public.store_settings');
  assert.deepEqual(result.rows[0], { business_name: 'Joyería Rocha', address: 'Granada', whatsapp: '50512345678', payment_details: 'Banco 123' });
  await db.query("select public.save_store_settings('Joyería Rocha',null,null,null)");
  assert.equal((await db.query('select count(*)::int as count from public.store_settings')).rows[0].count, 1);
  await db.exec(`select set_config('request.jwt.claim.sub','${other}',false)`);
  assert.equal((await db.query('select * from public.store_settings')).rows.length, 0);
  console.log('Store settings validation, administrator authorization and private reads: OK');
} finally { await db.close(); }
