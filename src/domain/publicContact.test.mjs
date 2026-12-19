import { test } from 'node:test';
import assert from 'node:assert/strict';
import { whatsappUrl, withoutUnmanagedContact } from './publicContact.ts';

test('only valid configured telephone numbers form WhatsApp URLs', () => {
  assert.equal(whatsappUrl('+505 8888 9999'), 'https://wa.me/50588889999');
  for (const bad of [undefined, '', '123', 'https://wa.me/50588889999', '1234567?x=1', '1234567890123456']) assert.equal(whatsappUrl(bad), '');
});
test('managed mode removes inherited phone and WhatsApp social links', () => {
  const base = { home: { whatsapp: '50581171182' }, socials: [
    { platform: 'WhatsApp', url: 'https://wa.me/50581171182' },
    { platform: 'Other', url: 'https://api.whatsapp.com/send?phone=50581171182' },
    { platform: 'Instagram', url: 'https://instagram.com/example' },
  ] };
  const safe = withoutUnmanagedContact(base);
  assert.equal(safe.home.whatsapp, '');
  assert.deepEqual(safe.socials.map(item => item.platform), ['Instagram']);
});
