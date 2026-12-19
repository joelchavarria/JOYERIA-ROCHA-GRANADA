import { useCallback, useEffect, useState } from 'react';
import { adminClient } from './client';
import { minorInteger } from './money';
import { Receipt } from '../receipts/Receipt';
import type { ReceiptBusiness, ReceiptSale } from '../receipts/types';

type SaleRow = { id: string; reference: string; created_at: string; currency: string; status: 'completed' | 'cancelled'; customer_name: string | null };
type LineRow = { id: string; product_name: string; variant_label: string; quantity: number; unit_price_minor: number | string };
type PaymentRow = { amount_minor: number | string; status: 'recorded' | 'cancelled' };
type ReceiptView = { business: ReceiptBusiness; sale: ReceiptSale };

export function SalesPanel({ online, version }: { online: boolean; version: number }) {
  const [sales, setSales] = useState<SaleRow[]>([]); const [loading, setLoading] = useState(false); const [error, setError] = useState(''); const [receipt, setReceipt] = useState<ReceiptView | null>(null);
  const refresh = useCallback(async () => {
    if (!adminClient || !online) return;
    setLoading(true); setError('');
    try {
      const result = await adminClient.from('sales').select('id,reference,created_at,currency,status,customer_name').order('created_at', { ascending: false }).limit(100);
      if (result.error) throw result.error;
      setSales((result.data ?? []) as SaleRow[]);
    } catch { setSales([]); setError('No se pudieron consultar las ventas. Comprueba tu conexión y permisos.'); }
    finally { setLoading(false); }
  }, [online]);
  useEffect(() => { void refresh(); }, [refresh, version]);
  async function openReceipt(row: SaleRow) {
    if (!adminClient || !online || loading) return;
    setLoading(true); setError(''); setReceipt(null);
    try {
      const [lineResult, paymentResult, storeResult] = await Promise.all([
        adminClient.from('sale_lines').select('id,product_name,variant_label,quantity,unit_price_minor').eq('sale_id', row.id),
        adminClient.from('payments').select('amount_minor,status').eq('sale_id', row.id),
        adminClient.from('store_settings').select('business_name,address,whatsapp').maybeSingle(),
      ]);
      if (lineResult.error || paymentResult.error || storeResult.error) throw new Error('read failed');
      const store = storeResult.data;
      if (!store?.business_name?.trim()) { setError('Para generar comprobantes debes configurar primero el nombre del negocio.'); return; }
      const rows = (lineResult.data ?? []) as LineRow[];
      if (!rows.length) { setError('La venta no tiene líneas registradas para generar un comprobante.'); return; }
      let total = 0n;
      const lines = rows.map(line => {
        const unit = minorInteger(line.unit_price_minor);
        if (unit === null || unit > BigInt(Number.MAX_SAFE_INTEGER) || !Number.isSafeInteger(line.quantity) || line.quantity < 1) throw new Error('invalid amounts');
        total += unit * BigInt(line.quantity);
        return { id: line.id, description: line.product_name, variantLabel: line.variant_label, quantity: line.quantity, unitPriceMinor: Number(unit) };
      });
      const recorded = ((paymentResult.data ?? []) as PaymentRow[]).filter(payment => payment.status === 'recorded');
      let paid = 0n;
      for (const payment of recorded) { const amount = minorInteger(payment.amount_minor); if (amount === null) throw new Error('invalid payment'); paid += amount; }
      const paymentStatus: ReceiptSale['paymentStatus'] = recorded.length === 0 ? 'unrecorded' : paid < total ? 'partially_paid' : 'paid';
      setReceipt({ business: { name: store.business_name, address: store.address || undefined, contact: store.whatsapp || undefined }, sale: { reference: row.reference, createdAt: row.created_at, currency: row.currency, status: row.status, paymentStatus, customerName: row.customer_name || undefined, lines } });
    } catch { setError('No se pudo generar el comprobante con los datos disponibles. Verifica permisos y datos de la venta.'); }
    finally { setLoading(false); }
  }
  return <section><h2>Ventas registradas</h2><p>Consulta las ventas y genera un comprobante comercial imprimible.</p><button type="button" disabled={!online || loading} onClick={() => void refresh()}>Actualizar ventas</button>
    {error && <p className="admin-notice" role="status">{error}</p>}
    {loading && <p>Cargando…</p>}
    {!loading && !error && sales.length === 0 && <p>No hay ventas disponibles para esta cuenta.</p>}
    {sales.map(sale => <article className="admin-order" key={sale.id}><h3>Venta {sale.reference}</h3><p>{new Date(sale.created_at).toLocaleString('es-NI')} · {sale.status === 'completed' ? 'Registrada' : 'Anulada'}</p><button type="button" disabled={!online || loading} onClick={() => void openReceipt(sale)}>Ver comprobante</button></article>)}
    <p>Se muestran hasta 100 ventas recientes. El comprobante no es una factura fiscal.</p>
    {receipt && <Receipt business={receipt.business} sale={receipt.sale} onClose={() => setReceipt(null)} />}
  </section>;
}
