import { test } from 'node:test';
import assert from 'node:assert/strict';
import { DEFAULT_BRANDING, parseBranding, brandingImageUrl, brandingEndpoint, trustedBrandLogo } from '../features/branding/domain/branding.ts';
const endpoint = 'https://store.example.test';
const logo = 'logo/11111111-1111-4111-8111-111111111111.webp';
const cover = 'cover/22222222-2222-4222-8222-222222222222.jpg';

test('saved public identity resolves only images in the configured store bucket', () => {
  const brand = parseBranding({ business_name: '  Mi joyería  ', logo_path: logo, cover_path: cover, payment_details: 'PRIVATE', address: 'PRIVATE' }, endpoint);
  assert.deepEqual(brand, { name: 'Mi joyería', logoUrl: `${endpoint}/storage/v1/object/public/store-branding/${logo}`, coverUrl: `${endpoint}/storage/v1/object/public/store-branding/${cover}` });
  assert.equal(trustedBrandLogo(brand.logoUrl, endpoint), true);
  assert.equal(trustedBrandLogo(DEFAULT_BRANDING.logoUrl, endpoint), true);
  assert.equal(trustedBrandLogo(brand.coverUrl, endpoint), false);
});

test('missing identity retains official defaults without exposing arbitrary fields', () => {
  for (const raw of [null, [], {}, { business_name: '', logo_path: null, cover_path: null }, { business_name: 'x'.repeat(201) }]) assert.deepEqual(parseBranding(raw, endpoint), DEFAULT_BRANDING);
});

test('path traversal, remote images and mismatched image kinds cannot be published through the URL mapper', () => {
  for (const path of ['https://evil.test/logo.webp', '../logo.webp', '/logo/x.webp', `../${logo}`, `${logo}?token=x`, `${logo}#x`, `logo/%2e%2e/a.webp`, cover, logo.replace('.webp', '.svg'), 'logo/not-a-uuid.webp']) {
    assert.equal(brandingImageUrl(path, 'logo', endpoint), DEFAULT_BRANDING.logoUrl);
  }
  for (const url of ['data:image/png;base64,AA', 'https://evil.test/image.webp', `${endpoint}/storage/v1/object/public/product-photos/${logo}`, `${endpoint}/storage/v1/object/public/store-branding/${logo}?token=x`]) assert.equal(trustedBrandLogo(url, endpoint), false);
});

test('production branding endpoints require HTTPS and reject credentials, paths and fragments', () => {
  for (const value of ['http://example.com', 'https://user:pass@example.com', 'https://example.com/elsewhere', 'https://example.com/?x=1', 'https://example.com/#x', 'javascript:alert(1)']) assert.equal(brandingEndpoint(value), null);
  assert.equal(brandingEndpoint(endpoint + '/'), endpoint);
  assert.equal(brandingEndpoint('http://localhost:4183'), 'http://localhost:4183');
});
