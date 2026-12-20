import { calculateReceipt } from './calculations.ts';
import type { ReceiptDocument, ReceiptSale } from './types';

export const SALE_STATUS_LABELS: Record<ReceiptSale['status'], string> = { completed: 'Finalizada', cancelled: 'Anulada' };
export const PAYMENT_STATUS_LABELS: Record<ReceiptSale['paymentStatus'], string> = {
  unrecorded: 'No registrado', pending: 'Pendiente', partially_paid: 'Pago parcial', paid: 'Pagado',
};

const receiptDate = new Intl.DateTimeFormat('es-NI', { dateStyle: 'long', timeStyle: 'short', timeZone: 'America/Managua' });
export function formatReceiptDate(value: string): string { return receiptDate.format(new Date(value)); }

export function validateReceipt(document: ReceiptDocument) {
  const { business, sale } = document;
  const calculation = calculateReceipt(sale.lines, sale.currency);
  if (!business.name.trim() || !sale.reference.trim() || !Number.isFinite(Date.parse(sale.createdAt)) ||
      !Object.hasOwn(SALE_STATUS_LABELS, sale.status) || !Object.hasOwn(PAYMENT_STATUS_LABELS, sale.paymentStatus) || !calculation) {
    throw new Error('No se puede generar el comprobante: faltan datos válidos de la venta.');
  }
  return calculation;
}

export function receiptFilename(reference: string): string {
  const safe = reference.normalize('NFKD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-zA-Z0-9_-]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 80);
  return `Joyeria-Rocha-${safe || 'comprobante'}.pdf`;
}
