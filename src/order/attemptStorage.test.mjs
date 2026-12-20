import { test } from 'node:test';
import assert from 'node:assert/strict';
import { isOrderResponse, loadAttempt, persistAttempt } from './attemptStorage.ts';

function storage() {
  const map = new Map();
  return { getItem: key => map.get(key) ?? null, setItem: (key, value) => map.set(key, value), removeItem: key => map.delete(key) };
}
const original = { payload: { requestId: '30000000-0000-0000-0000-000000000001', customerName: 'Ana', customerPhone: '+505 8888 1111', deliveryAddress: 'Granada', lines: [{ variantId: '20000000-0000-0000-0000-000000000001', quantity: 2 }] }, summary: ['Anillo × 2'] };

test('a reload restores exactly the same request for an idempotent retry', () => {
  const session = storage();
  assert.equal(persistAttempt(session, original), true);
  assert.deepEqual(loadAttempt(session), original);
  assert.equal(JSON.stringify(loadAttempt(session)).includes('turnstileToken'), false);
  const completed = { ...original, result: { reference: 'P-123', status: 'requested', lines: [{ product_name: 'Anillo', variant_label: '', quantity: 2, unit_price_minor: '2500', currency: 'NIO' }] } };
  assert.equal(persistAttempt(session, completed), true);
  assert.equal(loadAttempt(session).result.reference, 'P-123');
  assert.equal(persistAttempt(session, null), true);
  assert.equal(loadAttempt(session), null);
});

test('rejects corrupt and malformed stored requests and reports disabled storage', () => {
  const session = storage();
  session.setItem('joyeria-rocha-order-attempt-v1', JSON.stringify({ ...original, payload: { ...original.payload, requestId: 'invalid' } }));
  assert.equal(loadAttempt(session), null);
  assert.equal(session.getItem('joyeria-rocha-order-attempt-v1'), null);
  const unavailable = { getItem: () => { throw Error('blocked'); }, setItem: () => { throw Error('blocked'); }, removeItem: () => { throw Error('blocked'); } };
  assert.equal(loadAttempt(unavailable), null);
  assert.equal(persistAttempt(unavailable, original), false);
  assert.equal(persistAttempt(unavailable, null), false);
});


test('only a complete persisted-order response can enable the WhatsApp step', () => {
  const saved = { reference: 'P-123', status: 'requested', lines: [{ product_name: 'Anillo', variant_label: 'Dorado / 7', quantity: 2, unit_price_minor: '2500', currency: 'NIO' }] };
  assert.equal(isOrderResponse(saved), true);
  for (const invalid of [null, {}, { ...saved, status: 'failed' }, { ...saved, reference: '' }, { ...saved, lines: [] }, { ...saved, lines: [{ ...saved.lines[0], quantity: 1000 }] }, { ...saved, lines: [{ ...saved.lines[0], unit_price_minor: 2500 }] }]) {
    assert.equal(isOrderResponse(invalid), false);
  }
});
