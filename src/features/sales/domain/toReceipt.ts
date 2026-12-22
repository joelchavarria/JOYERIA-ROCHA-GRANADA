import { ROCHA_BRAND } from '../../../lib/brand.ts';
import { validateReceipt } from '../../../receipts/document.ts';
import { paymentBalance } from './payments.ts';
import type { ReceiptDocument } from '../../../receipts/types';
import type { SaleLineRecord, SalePaymentRecord, SaleRecord, StoreReceiptRecord } from './types';

function amount(value: number | string): bigint {
  if (typeof value === 'number' && (!Number.isSafeInteger(value) || value < 0)) throw new Error('Importe de venta inválido.');
  if (typeof value === 'string' && !/^\d+$/.test(value)) throw new Error('Importe de venta inválido.');
  const result = BigInt(value);
  if (result < 0n || result > 1_000_000_000_000n) throw new Error('Importe fuera de los límites del comprobante.');
  return result;
}

/** Map historical sale snapshots. Never recompute a receipt from today's catalog. */
export function toReceipt(sale: SaleRecord, rows: SaleLineRecord[], payments: SalePaymentRecord[], store: StoreReceiptRecord | null): ReceiptDocument {
  if (!store?.business_name.trim()) throw new Error('Configura primero el nombre del negocio en Ajustes.');
  const document: ReceiptDocument = {
    business: { name: store.business_name.trim(), logoUrl: store.logo_url || ROCHA_BRAND.logoUrl, address: store.address?.trim() || undefined, contact: store.whatsapp?.trim() || undefined },
    sale: {
      reference: sale.reference, createdAt: sale.created_at, currency: sale.currency, status: sale.status,
      customerName: sale.customer_name || undefined, customerPhone: sale.customer_phone || undefined, customerAddress: sale.delivery_address || undefined,
      paymentStatus: 'pending',
      lines: rows.map(line => ({ id: line.id, description: line.product_name, variantLabel: line.variant_label || undefined, quantity: line.quantity, unitPriceMinor: Number(amount(line.unit_price_minor)) })),
    },
  };
  const calculation = validateReceipt(document);
  Object.assign(document.sale, paymentBalance(calculation.totalMinor, payments));
  validateReceipt(document);
  return document;
}
