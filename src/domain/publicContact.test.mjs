import { test } from 'node:test';
import assert from 'node:assert/strict';
import { publicStoreAddress, whatsappUrl, withoutUnmanagedContact } from './publicContact.ts';

test('only valid configured telephone numbers form WhatsApp URLs', () => {
  assert.equal(whatsappUrl('+505 8888 9999'), 'https://wa.me/50588889999');
  for (const bad of [undefined, '', '123', 'https://wa.me/50588889999', '1234567?x=1', '1234567890123456']) assert.equal(whatsappUrl(bad), '');
});
test('managed mode removes inherited phone, address and WhatsApp social links', () => {
  const base = { home: { whatsapp: '50581171182', location: 'Dirección anterior', business_name: 'Joyería Rocha' }, socials: [
    { platform: 'WhatsApp', url: 'https://wa.me/50581171182' },
    { platform: 'Other', url: 'https://api.whatsapp.com/send?phone=50581171182' },
    { platform: 'Instagram', url: 'https://instagram.com/example' },
  ] };
  const safe = withoutUnmanagedContact(base);
  assert.equal(safe.home.whatsapp, '');
  assert.equal(safe.home.location, '');
  assert.equal(safe.home.business_name, 'Joyería Rocha');
  assert.equal(base.home.location, 'Dirección anterior');
  assert.deepEqual(safe.socials.map(item => item.platform), ['Instagram']);
});

test('public address accepts only the address string and handles absent or invalid responses', () => {
  assert.equal(publicStoreAddress('  Calle de prueba, Granada\nNicaragua  '), 'Calle de prueba, Granada\nNicaragua');
  assert.equal(publicStoreAddress('a'.repeat(500)), 'a'.repeat(500));
  for (const invalid of [undefined, null, '', '   ', 42, { address: 'Dirección', payment_details: 'private' }, ['Dirección'], 'a'.repeat(501)]) {
    assert.equal(publicStoreAddress(invalid), '');
  }
});
