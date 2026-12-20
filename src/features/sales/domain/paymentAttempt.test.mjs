import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readPaymentAttempt, savePaymentAttempt, clearPaymentAttempt, paymentAttemptKey } from './paymentAttempt.ts';

const actorA = '11111111-1111-4111-8111-111111111111';
const actorB = '22222222-2222-4222-8222-222222222222';
const attempt = { version: 1, requestId: '33333333-3333-4333-8333-333333333333', actorId: actorA, saleId: '44444444-4444-4444-8444-444444444444', saleReference: 'V-001', currency: 'NIO', amountMinor: 20000, method: 'cash', reference: null };
function storage() {
  const map = new Map();
  return { getItem: key => map.get(key) ?? null, setItem: (key, value) => map.set(key, value), removeItem: key => map.delete(key), map };
}

test('attempt reload retains the exact UUID and payload until explicitly cleared', () => {
  const saved = storage();
  assert.equal(readPaymentAttempt(saved, actorA), null);
  savePaymentAttempt(saved, attempt);
  const reloaded = { getItem: saved.getItem, setItem: saved.setItem, removeItem: saved.removeItem };
  assert.deepEqual(readPaymentAttempt(reloaded, actorA), attempt);
  savePaymentAttempt(reloaded, { ...attempt });
  assert.deepEqual(readPaymentAttempt(saved, actorA), attempt);
  clearPaymentAttempt(reloaded, attempt);
  assert.equal(readPaymentAttempt(saved, actorA), null);
});

test('pending attempts are isolated by actor and another actor cannot read or clear them', () => {
  const saved = storage(); savePaymentAttempt(saved, attempt);
  assert.equal(readPaymentAttempt(saved, actorB), null);
  const other = { ...attempt, actorId: actorB, requestId: '55555555-5555-4555-8555-555555555555' };
  savePaymentAttempt(saved, other); clearPaymentAttempt(saved, other);
  assert.deepEqual(readPaymentAttempt(saved, actorA), attempt);
  saved.setItem(paymentAttemptKey(actorB), JSON.stringify(attempt));
  assert.throws(() => readPaymentAttempt(saved, actorB));
  assert.deepEqual(readPaymentAttempt(saved, actorA), attempt);
});

test('a pending UUID cannot be replaced or reused for a changed amount, sale, method or reference', () => {
  const saved = storage(); savePaymentAttempt(saved, attempt);
  for (const changed of [
    { requestId: '55555555-5555-4555-8555-555555555555' },
    { amountMinor: 22000 },
    { saleId: '66666666-6666-4666-8666-666666666666' },
    { method: 'bank_transfer', reference: 'TRANS-001' },
    { currency: 'USD' },
  ]) {
    assert.throws(() => savePaymentAttempt(saved, { ...attempt, ...changed }));
    assert.deepEqual(readPaymentAttempt(saved, actorA), attempt, 'Rejected replacement must preserve the original attempt');
  }
});

test('a stale completion cannot clear a different pending operation', () => {
  const saved = storage(); savePaymentAttempt(saved, attempt);
  clearPaymentAttempt(saved, { ...attempt, requestId: '55555555-5555-4555-8555-555555555555' });
  assert.deepEqual(readPaymentAttempt(saved, actorA), attempt);
});

test('storage write/read failures and silently dropped writes prevent an untracked submission', () => {
  const quota = storage(); quota.setItem = () => { throw new Error('Quota exceeded'); };
  assert.throws(() => savePaymentAttempt(quota, attempt));
  const silent = storage(); silent.setItem = () => {};
  assert.throws(() => savePaymentAttempt(silent, attempt));
  const unavailable = storage(); unavailable.getItem = () => { throw new Error('Storage denied'); };
  assert.throws(() => readPaymentAttempt(unavailable, actorA));
  assert.throws(() => savePaymentAttempt(unavailable, attempt));
});

test('confirmed attempts are not reported cleared when removal fails or is silently ignored', () => {
  for (const removeItem of [() => { throw new Error('Storage denied'); }, () => {}]) {
    const saved = storage(); savePaymentAttempt(saved, attempt); saved.removeItem = removeItem;
    assert.throws(() => clearPaymentAttempt(saved, attempt));
    assert.deepEqual(readPaymentAttempt(saved, actorA), attempt);
  }
});

test('corrupted or invalid persisted attempts remain blocked for review, never silently discarded', () => {
  const cases = ['{broken', 'x'.repeat(2001), JSON.stringify({ ...attempt, amountMinor: 0 }), JSON.stringify({ ...attempt, actorId: actorB }), JSON.stringify({ ...attempt, method: 'card' }), JSON.stringify({ ...attempt, reference: 'cash must not have a reference' }), JSON.stringify({ ...attempt, requestId: 'invalid' })];
  for (const raw of cases) {
    const saved = storage(); saved.setItem(paymentAttemptKey(actorA), raw);
    assert.throws(() => readPaymentAttempt(saved, actorA));
    assert.throws(() => savePaymentAttempt(saved, attempt));
    assert.equal(saved.getItem(paymentAttemptKey(actorA)), raw);
  }
});
