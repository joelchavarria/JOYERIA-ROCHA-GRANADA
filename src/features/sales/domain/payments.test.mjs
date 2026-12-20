import { test } from 'node:test';
import assert from 'node:assert/strict';
import { paymentBalance, paymentInput, PaymentRegistrationError } from './payments.ts';

const details = { saleId: 'sale-1', saleReference: 'V-001', currency: 'NIO', saleStatus: 'completed', totalMinor: 42000, paidMinor: 0, balanceMinor: 42000, payments: [] };
const recorded = amount_minor => ({ amount_minor, status: 'recorded' });

test('cash partial and transfer balance preserve exact minor units and pending/paid state', () => {
  assert.deepEqual(paymentBalance(42000, []), { paidMinor: 0, balanceMinor: 42000, paymentStatus: 'pending' });
  assert.deepEqual(paymentBalance(42000, [recorded('20000')]), { paidMinor: 20000, balanceMinor: 22000, paymentStatus: 'pending' });
  assert.deepEqual(paymentBalance(42000, [recorded(20000), recorded('22000')]), { paidMinor: 42000, balanceMinor: 0, paymentStatus: 'paid' });
  assert.deepEqual(paymentBalance(30, [recorded(10), recorded(20)]), { paidMinor: 30, balanceMinor: 0, paymentStatus: 'paid' });
});

test('cancelled payments do not settle a sale and legacy excess never produces a negative balance', () => {
  assert.deepEqual(paymentBalance(42000, [{ amount_minor: '42000', status: 'cancelled' }]), { paidMinor: 0, balanceMinor: 42000, paymentStatus: 'pending' });
  assert.deepEqual(paymentBalance(42000, [recorded('20000'), { amount_minor: '22000', status: 'cancelled' }]), { paidMinor: 20000, balanceMinor: 22000, paymentStatus: 'pending' });
  assert.deepEqual(paymentBalance(42000, [recorded('42001')]), { paidMinor: 42001, balanceMinor: 0, paymentStatus: 'paid' });
});

test('invalid totals and recorded amounts cannot be used as a trusted balance', () => {
  for (const total of [-1, 0.5, NaN, Infinity, Number.MAX_SAFE_INTEGER, 1_000_000_000_001]) assert.throws(() => paymentBalance(total, []));
  for (const amount of [0, -1, '0', '-1', '1.5', 'NaN', NaN, Infinity, Number.MAX_SAFE_INTEGER + 1, '1000000000001']) assert.throws(() => paymentBalance(42000, [recorded(amount)]));
  assert.throws(() => paymentBalance(1_000_000_000_000, [recorded('1000000000000'), recorded(1)]));
  assert.throws(() => paymentBalance(42000, [{ amount_minor: 20000, status: 'pending' }]));
});

test('form amounts parse exact decimals without floating-point rounding', () => {
  for (const [amount, expected] of [['200', 20000], ['220.00', 22000], [' 0.01 ', 1], ['0,29', 29]]) {
    const input = { amount, method: 'bank_transfer', reference: '  TRANS-001  ' };
    assert.deepEqual(paymentInput(input, details), { amountMinor: expected, method: 'bank_transfer', reference: 'TRANS-001' });
    assert.equal(input.reference, '  TRANS-001  ', 'Parsing must not modify the form input');
  }
  assert.deepEqual(paymentInput({ amount: '200', method: 'cash', reference: 'not a cash reference' }, details), { amountMinor: 20000, method: 'cash', reference: null });
  assert.equal(paymentInput({ amount: '1', method: 'bank_transfer', reference: '  ' }, details).reference, null);
  assert.equal(paymentInput({ amount: '10000000000', method: 'cash', reference: '' }, { ...details, totalMinor: 1_000_000_000_000, balanceMinor: 1_000_000_000_000 }).amountMinor, 1_000_000_000_000);
});

test('form rejects invalid, excessive, zero or overprecise payments and cancelled sales', () => {
  for (const amount of ['', '0', '0.00', '-1', '420.01', '1.005', '1,000.00', '1e2', 'Infinity', 'NaN', '10000000000.01']) {
    assert.throws(() => paymentInput({ amount, method: 'cash', reference: '' }, details), amount);
  }
  assert.throws(() => paymentInput({ amount: '220.01', method: 'bank_transfer', reference: '' }, { ...details, paidMinor: 20000, balanceMinor: 22000 }));
  assert.throws(() => paymentInput({ amount: '0.01', method: 'cash', reference: '' }, { ...details, paidMinor: 42000, balanceMinor: 0 }));
  assert.throws(() => paymentInput({ amount: '1', method: 'cash', reference: '' }, { ...details, saleStatus: 'cancelled' }));
  assert.throws(() => paymentInput({ amount: '1', method: 'card', reference: '' }, details));
  assert.throws(() => paymentInput({ amount: '1', method: 'bank_transfer', reference: 'x'.repeat(121) }, details));
  assert.equal(paymentInput({ amount: '1', method: 'bank_transfer', reference: 'x'.repeat(120) }, details).reference.length, 120);
});

test('registration errors identify definitive rejection separately from uncertain network outcomes', () => {
  for (const definitive of [true, false]) {
    const error = new PaymentRegistrationError('Resultado de prueba', definitive);
    assert.ok(error instanceof Error); assert.equal(error.definitive, definitive); assert.equal(error.message, 'Resultado de prueba');
  }
});
