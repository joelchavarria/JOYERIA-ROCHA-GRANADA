import { test } from 'node:test';
import assert from 'node:assert/strict';
import { uploadBrandImage } from './brandImageUpload.ts';
import { brandingVersion, isBrandingConflict } from './brandingValidation.ts';

const draft = () => ({ path: 'logo/10000000-0000-4000-8000-000000000001.webp', blob: new Blob(['compressed image'], { type: 'image/webp' }), filename: 'logo.png', previewUrl: 'blob:preview' });

test('lost storage response is accepted only when the same compressed bytes already exist', async () => {
  const item = draft();
  await uploadBrandImage(item, { upload: async () => { throw Error('response lost'); }, download: async () => item.blob });
  assert.equal(item.uploaded, true);
  for (const blob of [new Blob(['different image'], { type: 'image/webp' }), new Blob(['compressed image'], { type: 'image/jpeg' })]) {
    const wrong = draft();
    await assert.rejects(uploadBrandImage(wrong, { upload: async () => { throw Error('conflict'); }, download: async () => blob }), /No se confirmó/);
    assert.equal(wrong.uploaded, undefined);
  }
});

test('a failed attempt retries the same object and confirmed uploads are not repeated', async () => {
  const item = draft(), paths = [];
  let offline = true;
  const storage = { upload: async path => { paths.push(path); if (offline) throw Error('offline'); }, download: async () => { throw Error('offline'); } };
  await assert.rejects(uploadBrandImage(item, storage));
  offline = false;
  await uploadBrandImage(item, storage);
  await uploadBrandImage(item, storage);
  assert.deepEqual(paths, [item.path, item.path]);
  assert.equal(item.uploaded, true);
});

test('empty and malformed version responses cannot confirm an image save', () => {
  for (const value of [null, undefined, '', ' ', false, true, [], {}, '-1', 1.5, '1.5', -1, NaN, Infinity, Number.MAX_SAFE_INTEGER + 1, '9007199254740992']) assert.equal(brandingVersion(value), null);
  assert.equal(brandingVersion(0), 0);
  assert.equal(brandingVersion('14'), 14);
  assert.equal(brandingVersion(1), 1);
});

test('the SQL version conflict is distinct from unrelated validation failures', () => {
  assert.equal(isBrandingConflict({ code: '22023', message: 'Brand assets changed; reload before saving' }), true);
  assert.equal(isBrandingConflict({ code: '22023', message: 'Invalid brand assets' }), false);
  assert.equal(isBrandingConflict({ code: '42501', message: 'Not authorized' }), false);
});
