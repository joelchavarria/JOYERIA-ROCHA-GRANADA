import { adminClient } from '../../../lib/supabase/adminClient';
import { validateReceipt } from '../../../receipts/document';
import { toReceipt } from '../domain/toReceipt';
import { PaymentRegistrationError } from '../domain/payments';
import { brandingImageUrl } from '../../branding/domain/branding';
import type { SaleExportRecord, SaleLineRecord, SalePaymentHistoryRecord, SaleRecord, SalesRepository, SaleSummary } from '../domain/types';

function client() {
  if (!adminClient) throw new Error('La administración no está conectada.');
  return adminClient;
}

async function loadSale(id: string, signal: AbortSignal) {
  const database = client();
  const [sale, lines, payments, store] = await Promise.all([
    database.from('sales').select('id,reference,created_at,currency,status,customer_name,customer_phone,delivery_address').eq('id', id).abortSignal(signal).single(),
    database.from('sale_lines').select('id,product_name,variant_label,quantity,unit_price_minor', { count: 'exact' }).eq('sale_id', id).order('id').abortSignal(signal),
    database.from('payments').select('id,amount_minor,status,method,reference,created_at', { count: 'exact' }).eq('sale_id', id).order('created_at').abortSignal(signal),
    database.from('store_settings').select('business_name,address,whatsapp,logo_path').abortSignal(signal).maybeSingle(),
  ]);
  if (sale.error || lines.error || payments.error || store.error || !sale.data || lines.count !== lines.data?.length || payments.count !== payments.data?.length) {
    throw new Error('No se pudo cargar el detalle completo. Comprueba tu conexión y permisos e inténtalo otra vez.');
  }
  const records = payments.data as SalePaymentHistoryRecord[];
  const document = toReceipt(sale.data as SaleRecord, lines.data as SaleLineRecord[], records, store.data && {
    ...store.data, logo_url: brandingImageUrl(store.data.logo_path, 'logo', import.meta.env.VITE_SUPABASE_URL ?? ''),
  });
  return { sale: sale.data as SaleRecord, records, document };
}

export const salesRepository: SalesRepository = {
  async list(signal) {
    const result = await client().from('sales').select('id,reference,created_at,currency,status,customer_name').order('created_at', { ascending: false }).limit(100).abortSignal(signal);
    if (result.error) throw new Error('No se pudieron consultar las ventas. Comprueba tu conexión y permisos.');
    return (result.data ?? []) as SaleSummary[];
  },
  async exportRows(from, to, signal) {
    let query = client().from('sales').select('id,reference,created_at,currency,status,customer_name,delivery_address,sale_lines(product_name,variant_label,quantity,unit_price_minor),payments(amount_minor,status,method)').order('created_at', { ascending: true }).abortSignal(signal);
    if (from) query = query.gte('created_at', from);
    if (to) query = query.lt('created_at', to);
    const result = await query;
    if (result.error) throw new Error('No se pudieron consultar las ventas del periodo seleccionado.');
    return (result.data ?? []) as unknown as SaleExportRecord[];
  },
  async receipt(id, signal) {
    return (await loadSale(id, signal)).document;
  },
  async payments(id, signal) {
    const { sale, records, document } = await loadSale(id, signal);
    return {
      saleId: sale.id, saleReference: sale.reference, currency: sale.currency, saleStatus: sale.status,
      totalMinor: validateReceipt(document).totalMinor, paidMinor: document.sale.paidMinor!, balanceMinor: document.sale.balanceMinor!,
      payments: records.filter(payment => payment.status === 'recorded').map(payment => ({
        id: payment.id, amountMinor: Number(payment.amount_minor), method: payment.method,
        reference: payment.reference || undefined, createdAt: payment.created_at,
      })),
    };
  },
  async registerPayment(attempt) {
    const database = client();
    const { data: { session } } = await database.auth.getSession();
    if (session?.user.id !== attempt.actorId) throw new PaymentRegistrationError('Inicia sesión con la cuenta que inició este pago para confirmar su resultado.', false);
    const { data, error } = await database.rpc('register_sale_payment', {
      p_request_id: attempt.requestId, p_sale_id: attempt.saleId, p_amount_minor: attempt.amountMinor,
      p_method: attempt.method, p_reference: attempt.reference,
    }).abortSignal(AbortSignal.timeout(20_000));
    if (error) {
      if (error.code === '22023') throw new PaymentRegistrationError('El pago fue rechazado. Revisa el saldo actualizado y los datos antes de intentarlo de nuevo.', true);
      throw new PaymentRegistrationError('No se pudo confirmar el resultado. Conservamos la referencia para reintentar el mismo pago.', false);
    }
    if (typeof data !== 'string' || !/^[0-9a-f-]{36}$/i.test(data)) throw new PaymentRegistrationError('No recibimos una confirmación válida. Reintenta el mismo pago.', false);
    return data;
  },
};
