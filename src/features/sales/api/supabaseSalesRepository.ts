import { adminClient } from '../../../lib/supabase/adminClient';
import { toReceipt } from '../domain/toReceipt';
import type { SaleLineRecord, SalePaymentRecord, SaleRecord, SalesRepository, SaleSummary } from '../domain/types';

function client() {
  if (!adminClient) throw new Error('La administración no está conectada.');
  return adminClient;
}

export const salesRepository: SalesRepository = {
  async list(signal) {
    const result = await client().from('sales').select('id,reference,created_at,currency,status,customer_name').order('created_at', { ascending: false }).limit(100).abortSignal(signal);
    if (result.error) throw new Error('No se pudieron consultar las ventas. Comprueba tu conexión y permisos.');
    return (result.data ?? []) as SaleSummary[];
  },
  async receipt(id, signal) {
    const database = client();
    const [sale, lines, payments, store] = await Promise.all([
      database.from('sales').select('id,reference,created_at,currency,status,customer_name,customer_phone,delivery_address').eq('id', id).abortSignal(signal).single(),
      database.from('sale_lines').select('id,product_name,variant_label,quantity,unit_price_minor', { count: 'exact' }).eq('sale_id', id).order('id').abortSignal(signal),
      database.from('payments').select('amount_minor,status', { count: 'exact' }).eq('sale_id', id).abortSignal(signal),
      database.from('store_settings').select('business_name,address,whatsapp').abortSignal(signal).maybeSingle(),
    ]);
    if (sale.error || lines.error || payments.error || store.error || !sale.data || lines.count !== lines.data?.length || payments.count !== payments.data?.length) {
      throw new Error('No se pudo cargar el comprobante completo. Comprueba tu conexión y permisos e inténtalo otra vez.');
    }
    return toReceipt(sale.data as SaleRecord, lines.data as SaleLineRecord[], payments.data as SalePaymentRecord[], store.data);
  },
};
