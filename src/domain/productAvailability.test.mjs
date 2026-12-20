import { test } from 'node:test';
import assert from 'node:assert/strict';
import { canAddToSelection, matchesAvailability, matchesPriceLimit, compareProductPrices } from './productAvailability.ts';

const priced = { id: 'variant', price: 100, stock: 3, madeToOrder: false };
const inquiry = { id: 'product', price: 0, stock: 0, madeToOrder: false, inquiryOnly: true };

test('inquiry pieces cannot be selected even if stale numeric fields imply availability', () => {
  assert.equal(canAddToSelection(inquiry), false);
  assert.equal(canAddToSelection({ ...inquiry, stock: 7, madeToOrder: true }), false);
  assert.equal(canAddToSelection(priced), true);
  assert.equal(canAddToSelection({ ...priced, stock: 0 }), false);
  assert.equal(canAddToSelection({ ...priced, stock: 0, madeToOrder: true }), true);
});

test('inquiry availability is not advertised as in stock or made to order', () => {
  assert.equal(matchesAvailability(inquiry, 'todos'), true);
  assert.equal(matchesAvailability(inquiry, 'consulta'), true);
  assert.equal(matchesAvailability(inquiry, 'disponible'), false);
  assert.equal(matchesAvailability(inquiry, 'encargo'), false);
  assert.equal(matchesAvailability(priced, 'consulta'), false);
  assert.equal(matchesAvailability(priced, 'disponible'), true);
  assert.equal(matchesAvailability({ ...priced, stock: 0, madeToOrder: true }, 'encargo'), true);
});

test('inquiry prices are unknown, not free or within a selected budget', () => {
  assert.equal(matchesPriceLimit(inquiry, null), true);
  assert.equal(matchesPriceLimit(inquiry, 0), false);
  assert.equal(matchesPriceLimit(inquiry, 10000), false);
  assert.equal(matchesPriceLimit(priced, 99), false);
  assert.equal(matchesPriceLimit(priced, 100), true);
  assert.equal(matchesPriceLimit({ ...priced, price: 0 }, 0), true);
});

test('unknown prices sort after priced variants in both directions', () => {
  const more = { ...priced, id: 'costlier', price: 200 };
  const input = [inquiry, priced, more];
  assert.deepEqual([...input].sort((a, b) => compareProductPrices(a, b, false)).map(p => p.id), ['variant', 'costlier', 'product']);
  assert.deepEqual([...input].sort((a, b) => compareProductPrices(a, b, true)).map(p => p.id), ['costlier', 'variant', 'product']);
});
