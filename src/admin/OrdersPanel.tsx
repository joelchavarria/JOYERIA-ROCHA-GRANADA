import { useCallback, useEffect, useState } from 'react';
import { adminClient } from './client';

type OrderLine = { id: string; product_name: string; variant_label: string; quantity: number; unit_price_minor: number; currency: string };
type Order = { id: string; reference: string; customer_name: string; customer_phone: string; delivery_address: string | null; notes: string | null; status: string; created_at: string; order_request_lines: OrderLine[] };
const statusNames: Record<string, string> = { requested: 'Solicitud creada', in_conversation: 'En conversación', confirmed: 'Confirmado', completed: 'Finalizado', cancelled: 'Cancelado' };
const transitions: Record<string, string[]> = { requested: ['in_conversation', 'cancelled'], in_conversation: ['confirmed', 'cancelled'], confirmed: ['in_conversation', 'completed', 'cancelled'] };
function money(amount: number, currency: string) {
  try { return new Intl.NumberFormat('es-NI', { style: 'currency', currency }).format(amount / 100); } catch { return `${currency} ${(amount / 100).toFixed(2)}`; }
}
function dateLabel(date: string) { const value = new Date(date); return Number.isNaN(value.getTime()) ? date : value.toLocaleString('es-NI'); }
function totals(lines: OrderLine[]): string[] {
  const sums = new Map<string, number>();
  for (const line of lines) {
    const value = line.quantity * line.unit_price_minor;
    const result = (sums.get(line.currency) ?? 0) + value;
    if (!Number.isSafeInteger(value) || !Number.isSafeInteger(result)) return ['Total no disponible'];
    sums.set(line.currency, result);
  }
  return Array.from(sums, ([currency, value]) => money(value, currency));
}
type Start = (name: 'set_order_status', args: Record<string, unknown>, description: string) => void;
export function OrdersPanel({ online, busy, version, start }: { online: boolean; busy: boolean; version: number; start: Start }) {
  const [orders, setOrders] = useState<Order[]>([]); const [loading, setLoading] = useState(false); const [error, setError] = useState('');
  const [completedSales, setCompletedSales] = useState<Set<string>>(new Set());
  const refresh = useCallback(async () => {
    if (!adminClient || !online) return;
    setLoading(true); setError('');
    try {
      const { data, error: queryError } = await adminClient.from('order_requests')
        .select('id,reference,customer_name,customer_phone,delivery_address,notes,status,created_at,order_request_lines(id,product_name,variant_label,quantity,unit_price_minor,currency)')
        .order('created_at', { ascending: false }).limit(100);
      if (queryError) { setOrders([]); setError('No se pudieron cargar las solicitudes. Comprueba la conexión y los permisos de esta cuenta.'); return; }
      const result = (data ?? []) as Order[];
      const ids = result.map(order => order.id);
      if (ids.length) {
        const salesResult = await adminClient.from('sales').select('order_request_id').eq('status', 'completed').in('order_request_id', ids);
        if (salesResult.error) { setOrders([]); setCompletedSales(new Set()); setError('No se pudieron verificar las ventas vinculadas. Comprueba los permisos de esta cuenta.'); return; }
        setCompletedSales(new Set((salesResult.data ?? []).map(sale => sale.order_request_id as string)));
      } else setCompletedSales(new Set());
      setOrders(result);
    } catch { setOrders([]); setError('No se pudieron cargar las solicitudes. Comprueba la conexión.'); }
    finally { setLoading(false); }
  }, [online]);
  useEffect(() => { void refresh(); }, [refresh, version]);
  return <section><h2>Solicitudes de pedidos</h2><p>Una solicitud guardada no confirma que el cliente haya enviado su mensaje por WhatsApp.</p><button type="button" disabled={!online || loading} onClick={() => void refresh()}>Actualizar solicitudes</button>
    {error && <p className="admin-notice" role="status">{error}</p>}
    {loading ? <p>Cargando solicitudes…</p> : !error && orders.length === 0 ? <p>No hay solicitudes disponibles para esta cuenta.</p> : null}
    {orders.map(order => <article className="admin-order" key={order.id}>
      <h3>Solicitud {order.reference}</h3><p>{dateLabel(order.created_at)} · {statusNames[order.status] ?? order.status}</p>
      <dl><dt>Cliente</dt><dd>{order.customer_name}</dd><dt>Teléfono</dt><dd>{order.customer_phone}</dd>{order.delivery_address && <><dt>Dirección</dt><dd>{order.delivery_address}</dd></>}{order.notes && <><dt>Observaciones</dt><dd>{order.notes}</dd></>}</dl>
      {order.order_request_lines.length > 0 && <><ul>{order.order_request_lines.map(line => <li key={line.id}>{line.product_name}{line.variant_label ? ` · ${line.variant_label}` : ''} · {line.quantity} × {money(line.unit_price_minor, line.currency)}</li>)}</ul><p>Total estimado: {totals(order.order_request_lines).join(' + ')}</p></>}
      {(transitions[order.status] ?? []).map(next => <button key={next} type="button" disabled={!online || busy || (next === 'completed' && !completedSales.has(order.id))} onClick={() => { if (next === 'cancelled' && !window.confirm('¿Cancelar esta solicitud? No podrá volver a activarse desde el panel.')) return; start('set_order_status', { p_order_id: order.id, p_expected_status: order.status, p_status: next }, `Solicitud ${order.reference}: ${statusNames[next]}`); }}>{statusNames[next]}</button>)}
      {order.status === 'confirmed' && <p>Para finalizar, debe existir una venta completada vinculada a esta solicitud.</p>}
    </article>)}
    <p>Se muestran hasta 100 solicitudes recientes. Si otro usuario cambia una solicitud, actualiza la lista antes de intentarlo de nuevo.</p>
  </section>;
}
