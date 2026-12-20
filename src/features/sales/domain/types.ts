import type { ReceiptDocument } from '../../../receipts/types';

export type SaleSummary = {
  id: string;
  reference: string;
  created_at: string;
  currency: string;
  status: 'completed' | 'cancelled';
  customer_name: string | null;
};
export type SaleRecord = SaleSummary & { customer_phone: string | null; delivery_address: string | null };
export type SaleLineRecord = { id: string; product_name: string; variant_label: string; quantity: number; unit_price_minor: number | string };
export type SalePaymentRecord = { amount_minor: number | string; status: 'recorded' | 'cancelled' };
export type StoreReceiptRecord = { business_name: string; address: string | null; whatsapp: string | null };

/** The UI depends on this contract; Supabase is an adapter, not a UI concern. */
export interface SalesRepository {
  list(signal: AbortSignal): Promise<SaleSummary[]>;
  receipt(id: string, signal: AbortSignal): Promise<ReceiptDocument>;
}
