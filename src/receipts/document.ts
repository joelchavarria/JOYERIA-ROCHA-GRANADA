import { calculateReceipt } from './calculations.ts';
import type { ReceiptDocument, ReceiptSale } from './types';

export const SALE_STATUS_LABELS: Record<ReceiptSale['status'], string> = { completed: 'Finalizada', cancelled: 'Anulada' };
export const PAYMENT_STATUS_LABELS: Record<ReceiptSale['paymentStatus'], string> = {
  unrecorded: 'Pendiente', pending: 'Pendiente', partially_paid: 'Pendiente', paid: 'Pagado',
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
  if (sale.paidMinor !== undefined || sale.balanceMinor !== undefined) {
    if (!Number.isSafeInteger(sale.paidMinor) || !Number.isSafeInteger(sale.balanceMinor) ||
        sale.paidMinor! < 0 || sale.paidMinor! > 1_000_000_000_000 || sale.balanceMinor! < 0 ||
        sale.balanceMinor !== Math.max(0, calculation.totalMinor - sale.paidMinor!) ||
        (sale.paymentStatus === 'paid') !== (sale.balanceMinor === 0)) {
      throw new Error('El saldo del comprobante no coincide con los pagos registrados.');
    }
  }
  return calculation;
}

export function receiptFilename(reference: string): string {
  const safe = reference.normalize('NFKD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-zA-Z0-9_-]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 80);
  return `Joyeria-Rocha-${safe || 'comprobante'}.pdf`;
}
