import { test } from 'node:test';
import assert from 'node:assert/strict';
import { customerWhatsappUrl } from './whatsapp.ts';

test('creates a WhatsApp link for an international number without sending customer details', () => {
  const url = new URL(customerWhatsappUrl('+505 (8888) 1111', 'P-123'));
  assert.equal(url.origin, 'https://wa.me');
  assert.equal(url.pathname, '/50588881111');
  assert.match(url.searchParams.get('text'), /P-123/);
});

test('does not guess a country or accept malformed phone numbers', () => {
  for (const phone of ['88881111', '+000000000', '+505abc88881111', '++50588881111', '+1', '+1234567890123456']) {
    assert.equal(customerWhatsappUrl(phone, 'P-123'), null);
  }
});
