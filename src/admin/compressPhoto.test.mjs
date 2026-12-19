import { test } from 'node:test';
import assert from 'node:assert/strict';
import { compressPhoto, MAX_UPLOAD_BYTES } from './compressPhoto.ts';

async function withBrowser({ width = 4000, height = 3000, webp = true, size = 120_000, failDecode = false }, fn) {
  const original = { Image: globalThis.Image, document: globalThis.document, create: URL.createObjectURL, revoke: URL.revokeObjectURL };
  const draws = [], requests = [];
  let revoked = false;
  class FakeImage {
    naturalWidth = width; naturalHeight = height;
    set src(_) { queueMicrotask(() => failDecode ? this.onerror() : this.onload()); }
  }
  const ctx = { clearRect() {}, drawImage(_image, _x, _y, w, h) { draws.push([w, h]); }, fillRect() {} };
  const canvas = { width: 0, height: 0, getContext: () => ctx, toBlob(callback, type, quality) {
    requests.push({ type, quality });
    const mime = type === 'image/webp' && !webp ? 'image/png' : type;
    callback(new Blob([new Uint8Array(size)], { type: mime }));
  } };
  globalThis.Image = FakeImage; globalThis.document = { createElement: () => canvas };
  URL.createObjectURL = () => 'blob:test'; URL.revokeObjectURL = () => { revoked = true; };
  try { await fn({ draws, requests, revoked: () => revoked }); }
  finally { globalThis.Image = original.Image; globalThis.document = original.document; URL.createObjectURL = original.create; URL.revokeObjectURL = original.revoke; }
}

test('resizes and encodes locally to a small WebP and releases the source URL', async () => {
  await withBrowser({}, async ({ draws, revoked }) => {
    const result = await compressPhoto(new File(['input'], 'a.jpg', { type: 'image/jpeg' }));
    assert.deepEqual(draws[0], [1600, 1200]); assert.equal(result.extension, 'webp');
    assert.equal(result.blob.type, 'image/webp'); assert.ok(result.blob.size <= MAX_UPLOAD_BYTES); assert.ok(revoked());
  });
});
test('falls back to JPEG if the browser cannot encode WebP', async () => {
  await withBrowser({ webp: false }, async ({ requests }) => {
    const result = await compressPhoto(new File(['input'], 'a.png', { type: 'image/png' }));
    assert.equal(result.extension, 'jpg'); assert.equal(result.blob.type, 'image/jpeg');
    assert.deepEqual(requests.map(x => x.type), ['image/webp', 'image/jpeg']);
  });
});
test('rejects an image when all encodings exceed the hard upload limit', async () => {
  await withBrowser({ size: MAX_UPLOAD_BYTES + 1 }, async ({ draws, revoked }) => {
    await assert.rejects(compressPhoto(new File(['x'], 'a.jpg', { type: 'image/jpeg' })), /512 KB/);
    assert.ok(draws.length > 1); assert.ok(revoked());
  });
});
test('rejects damaged or unsupported images without uploading', async () => {
  await withBrowser({ failDecode: true }, async ({ revoked }) => {
    await assert.rejects(compressPhoto(new File(['x'], 'bad.jpg', { type: 'image/jpeg' })), /no se pudo leer/i);
    assert.ok(revoked());
    await assert.rejects(compressPhoto(new File(['x'], 'bad.gif', { type: 'image/gif' })), /JPEG, PNG o WebP/);
  });
});
