import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { pathToFileURL } from 'node:url';
if (!process.env.PGLITE_MODULE) throw new Error('Set PGLITE_MODULE to the PGlite entry point');
const { PGlite } = await import(pathToFileURL(process.env.PGLITE_MODULE));
const db = new PGlite();
try {
  await db.exec(`create schema storage; create table storage.buckets(id text primary key, file_size_limit bigint, allowed_mime_types text[]);
    insert into storage.buckets values ('product-photos',8388608,null),('unrelated',1234,null)`);
  await db.exec(await readFile(new URL('../migrations/202612190012_photo_size.sql', import.meta.url), 'utf8'));
  const rows = (await db.query('select * from storage.buckets order by id')).rows;
  assert.equal(Number(rows[0].file_size_limit), 524288);
  assert.deepEqual(rows[0].allowed_mime_types, ['image/jpeg','image/png','image/webp']);
  assert.equal(Number(rows[1].file_size_limit), 1234);
  console.log('Photo bucket limit and MIME configuration: OK (Storage API not simulated)');
} finally { await db.close(); }
