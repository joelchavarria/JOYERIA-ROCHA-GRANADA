import { test } from 'node:test';
import assert from 'node:assert/strict';
import { addSelection, CART_STORAGE_KEY, cartReferences, hydrateCart, persistCart, readStoredCart, remainingSelectionQuantity, selectionLimit } from './cartSelection.ts';

const piece = { id: 'variant-1', variantId: 'variant-1', productId: 'product-1', price: 100, stock: 3, madeToOrder: false, name: 'Anillo', imageUrl: 'blob:current-photo' };
const storageFor = value => {
  const values = new Map(value === undefined ? [] : [[CART_STORAGE_KEY, value]]);
  return { getItem: key => values.get(key) ?? null, setItem: (key, value) => values.set(key, value), removeItem: key => values.delete(key) };
};

test('adding quantities clamps the cumulative stock and rejects invalid or inquiry products', () => {
  const first = addSelection([], piece, 2);
  assert.equal(first[0].quantity, 2);
  assert.equal(remainingSelectionQuantity(piece, first), 1);
  const all = addSelection(first, piece, 2);
  assert.equal(all.length, 1);
  assert.equal(all[0].quantity, 3);
  assert.equal(remainingSelectionQuantity(piece, all), 0);
  for (const invalid of [0, -1, 1.5, NaN, Infinity, 1000]) assert.deepEqual(addSelection([], piece, invalid), []);
  assert.deepEqual(addSelection([], { ...piece, inquiryOnly: true }, 1), []);
  assert.deepEqual(addSelection([], { ...piece, stock: 0 }, 1), []);
});

test('made-to-order variants allow quantities beyond stock but never above 999', () => {
  const custom = { ...piece, stock: 0, madeToOrder: true };
  assert.equal(selectionLimit(custom), 999);
  assert.equal(addSelection(addSelection([], custom, 700), custom, 600)[0].quantity, 999);
  assert.equal(selectionLimit({ ...piece, stock: 4000 }), 999);
  assert.equal(selectionLimit({ ...piece, stock: -1 }), 0);
  assert.equal(selectionLimit({ ...piece, stock: NaN }), 0);
  assert.equal(selectionLimit({ ...piece, inquiryOnly: true, madeToOrder: true }), 0);
});

test('persistent payload contains only identifiers and quantities', () => {
  const storage = storageFor();
  persistCart(storage, [{ product: { ...piece, customerName: 'Not stored', token: 'Not stored' }, quantity: 2 }]);
  assert.deepEqual(JSON.parse(storage.getItem(CART_STORAGE_KEY)), [{ id: 'variant-1', quantity: 2 }]);
  assert.deepEqual(readStoredCart(storage), [{ id: 'variant-1', quantity: 2 }]);
  persistCart(storage, []);
  assert.equal(storage.getItem(CART_STORAGE_KEY), null);
});

test('restoration uses current price, image and stock, dropping unavailable and missing IDs', () => {
  const current = { ...piece, price: 150, imageUrl: 'blob:new-photo', stock: 2 };
  const lines = [{ id: piece.id, quantity: 3 }, { id: 'missing', quantity: 1 }, { id: 'soldout', quantity: 1 }, { id: 'inquiry', quantity: 1 }];
  const restored = hydrateCart(lines, [current, { ...piece, id: 'soldout', stock: 0 }, { ...piece, id: 'inquiry', inquiryOnly: true }]);
  assert.deepEqual(restored, [{ product: current, quantity: 2 }]);
  assert.equal(restored[0].product.price, 150);
  assert.equal(restored[0].product.imageUrl, 'blob:new-photo');
  assert.deepEqual(cartReferences(restored), [{ id: piece.id, quantity: 2 }]);
});

test('malformed persistence cannot inject product fields, negative or fractional quantities', () => {
  for (const raw of ['not json', '{}', 'null', 'x'.repeat(50001)]) assert.deepEqual(readStoredCart(storageFor(raw)), []);
  const stored = JSON.stringify([{ id: piece.id, quantity: 2, price: 1, product: piece }, { id: 'zero', quantity: 0 }, { id: 'fraction', quantity: 1.5 }, { id: 'too-many', quantity: 1000 }, null]);
  assert.deepEqual(readStoredCart(storageFor(stored)), [{ id: piece.id, quantity: 2 }]);
  assert.deepEqual(hydrateCart([{ id: piece.id, quantity: 2 }, { id: piece.id, quantity: 2 }], [piece]), [{ product: piece, quantity: 3 }]);
});

test('disabled storage does not break the in-memory cart', () => {
  const disabled = { getItem() { throw Error('blocked'); }, setItem() { throw Error('blocked'); }, removeItem() { throw Error('blocked'); } };
  assert.deepEqual(readStoredCart(disabled), []);
  assert.doesNotThrow(() => persistCart(disabled, [{ product: piece, quantity: 1 }]));
});

test('cart stays within the order service limit of 50 distinct variants', () => {
  const catalog = Array.from({ length: 51 }, (_, i) => ({ ...piece, id: `variant-${i}` }));
  const cart = hydrateCart(catalog.map(product => ({ id: product.id, quantity: 1 })), catalog);
  assert.equal(cart.length, 50);
  assert.equal(addSelection(cart, catalog[50], 1).length, 50);
  assert.equal(remainingSelectionQuantity(catalog[50], cart), 0);
  assert.equal(remainingSelectionQuantity(catalog[0], cart), 2);
  assert.equal(addSelection(cart, catalog[0], 1)[0].quantity, 2);
});
