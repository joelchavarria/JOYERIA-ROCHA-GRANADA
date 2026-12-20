import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createReceiptPdf } from './createReceiptPdf.ts';

const logo = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=';
const document = { business: { name: 'Joyería Rocha', address: 'Granada, Nicaragua' }, sale: { reference: 'V-PRUEBA', createdAt: '2026-12-19T18:00:00Z', currency: 'NIO', status: 'completed', paymentStatus: 'unrecorded', customerName: 'María Pérez', lines: [{ id: '1', description: 'Aretes de corazón', variantLabel: 'Dorado', quantity: 1, unitPriceMinor: 20000 }] } };

test('export produces a real vector PDF with embedded logo, not a screenshot or HTML', () => {
  const result = Buffer.from(createReceiptPdf(document, logo));
  assert.match(result.toString('latin1'), /^%PDF-/);
  assert.match(result.toString('latin1'), /\/Subtype \/Image/);
  assert.equal((result.toString('latin1').match(/\/Type \/Page\b/g) || []).length, 1);
  assert.ok(result.length > 1000 && result.length < 100_000);
});

test('many products paginate automatically and retain valid PDF pages', () => {
  const lines = Array.from({ length: 100 }, (_, index) => ({ ...document.sale.lines[0], id: String(index), description: `Pieza ${index + 1} — Collar de corazón y detalle de la colección`, quantity: 2 }));
  const result = Buffer.from(createReceiptPdf({ ...document, sale: { ...document.sale, lines } }, logo)).toString('latin1');
  assert.ok((result.match(/\/Type \/Page\b/g) || []).length >= 3);
  assert.match(result, /%%EOF/);
});

test('invalid receipts and unsupported logo inputs fail before a download is created', () => {
  assert.throws(() => createReceiptPdf({ ...document, sale: { ...document.sale, lines: [] } }, logo));
  assert.throws(() => createReceiptPdf(document, 'https://external.invalid/logo.png'));
});
