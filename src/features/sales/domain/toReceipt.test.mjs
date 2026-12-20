import { test } from 'node:test';
import assert from 'node:assert/strict';
import { toReceipt } from './toReceipt.ts';
import { validateReceipt, receiptFilename } from '../../../receipts/document.ts';

const sale = { id: 'sale-1', reference: 'V-001', created_at: '2026-12-19T18:00:00Z', currency: 'NIO', status: 'completed', customer_name: 'María Pérez', customer_phone: '+50500000000', delivery_address: 'Dirección de prueba' };
const store = { business_name: 'Joyería Rocha', address: 'Granada, Nicaragua', whatsapp: null };
const rows = [{ id: '1', product_name: 'Aretes de corazón', variant_label: 'Dorado', quantity: 1, unit_price_minor: '20000' }, { id: '2', product_name: 'Collar de corazón abierto', variant_label: 'Dorado', quantity: 1, unit_price_minor: 22000 }];

test('receipt preserves historical prices, stored address and customer details with exact NIO total', () => {
  const receipt = toReceipt(sale, rows, [], store);
  assert.equal(validateReceipt(receipt).totalMinor, 42000);
  assert.equal(receipt.sale.paymentStatus, 'pending');
  assert.equal(receipt.sale.paidMinor, 0);
  assert.equal(receipt.sale.balanceMinor, 42000);
  assert.equal(receipt.business.address, store.address);
  assert.equal(receipt.business.logoUrl, '/brand/joyeria-rocha-logo.webp');
  assert.equal(receipt.sale.customerPhone, sale.customer_phone);
  assert.equal(receipt.sale.customerAddress, sale.delivery_address);
});

test('payment status comes only from recorded payments, independent of sale completion or cancellation', () => {
  const payment = amount_minor => ({ amount_minor, status: 'recorded' });
  assert.equal(toReceipt(sale, rows, [{ amount_minor: '42000', status: 'cancelled' }], store).sale.paymentStatus, 'pending');
  assert.equal(toReceipt(sale, rows, [payment('10000')], store).sale.paymentStatus, 'pending');
  assert.equal(toReceipt(sale, rows, [payment('20000'), payment(22000)], store).sale.paymentStatus, 'paid');
  assert.throws(() => toReceipt(sale, rows, [payment('0')], store));
  const partial = toReceipt(sale, rows, [payment('20000')], store);
  assert.equal(partial.sale.paidMinor, 20000); assert.equal(partial.sale.balanceMinor, 22000);
  const paid = toReceipt(sale, rows, [payment('20000'), payment('22000')], store);
  assert.equal(paid.sale.paidMinor, 42000); assert.equal(paid.sale.balanceMinor, 0);
  const cancelled = toReceipt({ ...sale, status: 'cancelled' }, rows, [payment(42000)], store);
  assert.equal(cancelled.sale.status, 'cancelled'); assert.equal(cancelled.sale.paymentStatus, 'paid');
});

test('unsafe, incomplete and invalid monetary or identifying records cannot generate a receipt', () => {
  for (const invalid of ['-1', '1.25', 'NaN', '1000000000001', Number.MAX_SAFE_INTEGER + 1, Infinity]) {
    assert.throws(() => toReceipt(sale, [{ ...rows[0], unit_price_minor: invalid }], [], store));
  }
  for (const quantity of [0, -1, 1.5, Number.MAX_SAFE_INTEGER]) assert.throws(() => toReceipt(sale, [{ ...rows[0], quantity }], [], store));
  assert.throws(() => toReceipt(sale, [], [], store));
  assert.throws(() => toReceipt(sale, rows, [], null));
  assert.throws(() => toReceipt({ ...sale, created_at: 'not a date' }, rows, [], store));
  assert.throws(() => toReceipt(sale, rows, [{ amount_minor: '0.3', status: 'recorded' }], store));
  assert.throws(() => toReceipt(sale, rows, [{ amount_minor: '20', status: 'unknown' }], store));
  assert.throws(() => toReceipt(sale, [{ ...rows[0], unit_price_minor: 1_000_000_000_000 }, rows[1]], [], store));
});

test('download names cannot contain paths or unsafe characters', () => {
  assert.equal(receiptFilename('../../V-001?x=1#'), 'Joyeria-Rocha-V-001-x-1.pdf');
  assert.equal(receiptFilename('///'), 'Joyeria-Rocha-comprobante.pdf');
  assert.ok(receiptFilename('a'.repeat(300)).length < 100);
});

test('receipt rejects mismatched paid totals, outstanding balance or payment status', () => {
  const document = toReceipt(sale, rows, [{ amount_minor: 20000, status: 'recorded' }], store);
  for (const altered of [{ balanceMinor: 0 }, { balanceMinor: -1 }, { paidMinor: 0 }, { paidMinor: 0.1 }, { paymentStatus: 'paid' }]) {
    assert.throws(() => validateReceipt({ ...document, sale: { ...document.sale, ...altered } }));
  }
});
