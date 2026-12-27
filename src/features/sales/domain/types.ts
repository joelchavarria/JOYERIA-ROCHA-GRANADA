import type { ReceiptDocument } from '../../../receipts/types';

export type SaleSummary = {
  id: string;
  reference: string;
  created_at: string;
  currency: string;
  status: 'completed' | 'cancelled';
  customer_name: string | null;
};
export type SaleExportRecord = SaleSummary & {
  delivery_address: string | null;
  lines: Array<{ product_name: string; variant_label: string; quantity: number; unit_price_minor: number | string }>;
  payments: Array<{ amount_minor: number | string; status: 'recorded' | 'cancelled'; method: string }>;
};
export type SaleRecord = SaleSummary & { customer_phone: string | null; delivery_address: string | null };
export type SaleLineRecord = { id: string; product_name: string; variant_label: string; quantity: number; unit_price_minor: number | string };
export type SalePaymentRecord = { amount_minor: number | string; status: 'recorded' | 'cancelled' };
export type PaymentMethod = 'cash' | 'bank_transfer';
export type SalePaymentHistoryRecord = SalePaymentRecord & { id: string; method: string; reference: string | null; created_at: string };
export type PaymentHistoryItem = { id: string; amountMinor: number; method: string; reference?: string; createdAt: string };
export type PaymentDetails = {
  saleId: string; saleReference: string; currency: string; saleStatus: 'completed' | 'cancelled';
  totalMinor: number; paidMinor: number; balanceMinor: number; payments: PaymentHistoryItem[];
};
export type PaymentAttempt = {
  version: 1; requestId: string; actorId: string; saleId: string; saleReference: string; currency: string;
  amountMinor: number; method: PaymentMethod; reference: string | null;
};
export type PaymentFormInput = { amount: string; method: PaymentMethod; reference: string };
export type StoreReceiptRecord = { business_name: string; address: string | null; whatsapp: string | null; logo_url?: string };

/** The UI depends on this contract; Supabase is an adapter, not a UI concern. */
export interface SalesRepository {
  list(signal: AbortSignal): Promise<SaleSummary[]>;
  exportRows(from: string | null, to: string | null, signal: AbortSignal): Promise<SaleExportRecord[]>;
  receipt(id: string, signal: AbortSignal): Promise<ReceiptDocument>;
  payments(id: string, signal: AbortSignal): Promise<PaymentDetails>;
  registerPayment(attempt: PaymentAttempt): Promise<string>;
}
