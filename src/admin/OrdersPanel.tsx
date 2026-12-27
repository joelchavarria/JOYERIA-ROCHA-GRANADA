import { useCallback, useEffect, useState } from 'react';
import { adminClient } from '../lib/supabase/adminClient';
import { displayMinor, minorInteger } from '../domain/money';
import { customerWhatsappUrl } from './whatsapp';
import { AdminConfirmDialog } from './AdminConfirmDialog';

type OrderLine = { id: string; product_name: string; variant_label: string; quantity: number; unit_price_minor: number | string; currency: string };
type Order = { id: string; reference: string; customer_name: string; customer_phone: string; delivery_address: string | null; notes: string | null; status: string; created_at: string; order_request_lines: OrderLine[] };
const statusNames: Record<string, string> = { requested: 'Solicitud creada', in_conversation: 'En conversación', confirmed: 'Confirmado', completed: 'Finalizado', cancelled: 'Cancelado' };
const transitions: Record<string, string[]> = { requested: ['in_conversation', 'cancelled'], in_conversation: ['confirmed', 'cancelled'], confirmed: ['in_conversation', 'completed', 'cancelled'] };
function money(amount: number | string, currency: string) {
  const minor = minorInteger(amount);
  if (minor === null) return 'Precio no disponible';
  try { return `${currency} ${displayMinor(minor, currency)}`; } catch { return 'Precio no disponible'; }
}
function dateLabel(date: string) { const value = new Date(date); return Number.isNaN(value.getTime()) ? date : value.toLocaleString('es-NI'); }
function totals(lines: OrderLine[]): string[] {
  const sums = new Map<string, bigint>();
  for (const line of lines) {
    const unit = minorInteger(line.unit_price_minor);
    if (unit === null || !Number.isSafeInteger(line.quantity) || line.quantity < 1) return ['Total no disponible'];
    sums.set(line.currency, (sums.get(line.currency) ?? 0n) + BigInt(line.quantity) * unit);
  }
  try { return Array.from(sums, ([currency, value]) => `${currency} ${displayMinor(value, currency)}`); } catch { return ['Total no disponible']; }
}
type Start = (name: 'set_order_status' | 'convert_order_to_sale', args: Record<string, unknown>, description: string) => void;
export function OrdersPanel({ online, busy, version, start }: { online: boolean; busy: boolean; version: number; start: Start }) {
  const [orders, setOrders] = useState<Order[]>([]); const [loading, setLoading] = useState(false); const [error, setError] = useState('');
  const [tab, setTab] = useState<'pending' | 'attending' | 'completed'>('pending');
  const [linkedSales, setLinkedSales] = useState<Map<string, string>>(new Map());
  const [confirmation, setConfirmation] = useState<{ title: string; description: string; confirmLabel: string; action: () => void } | null>(null);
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
        const salesResult = await adminClient.from('sales').select('order_request_id,status').in('order_request_id', ids);
        if (salesResult.error) { setOrders([]); setLinkedSales(new Map()); setError('No se pudieron verificar las ventas vinculadas. Comprueba los permisos de esta cuenta.'); return; }
        setLinkedSales(new Map((salesResult.data ?? []).map(sale => [sale.order_request_id as string, sale.status as string])));
      } else setLinkedSales(new Map());
      setOrders(result);
    } catch { setOrders([]); setError('No se pudieron cargar las solicitudes. Comprueba la conexión.'); }
    finally { setLoading(false); }
  }, [online]);
  useEffect(() => { void refresh(); }, [refresh, version]);
  const groups = {
    pending: orders.filter(order => order.status === 'requested'),
    attending: orders.filter(order => ['in_conversation', 'confirmed'].includes(order.status)),
    completed: orders.filter(order => ['completed', 'cancelled'].includes(order.status)),
  };
  const visibleOrders = groups[tab];
  return <section><h2>Solicitudes de pedidos</h2><p>Las solicitudes aparecen aquí antes de que el cliente abra WhatsApp. Confirmar el pedido no descuenta existencias; el inventario se descuenta al confirmar la venta.</p><button type="button" disabled={!online || loading} onClick={() => void refresh()}>Actualizar solicitudes</button>
    <div className="admin-order-tabs" role="tablist" aria-label="Estado de los pedidos"><button type="button" role="tab" aria-selected={tab === 'pending'} className={tab === 'pending' ? 'is-active' : ''} onClick={() => setTab('pending')}>Pendientes <span>{groups.pending.length}</span></button><button type="button" role="tab" aria-selected={tab === 'attending'} className={tab === 'attending' ? 'is-active' : ''} onClick={() => setTab('attending')}>Atendiendo <span>{groups.attending.length}</span></button><button type="button" role="tab" aria-selected={tab === 'completed'} className={tab === 'completed' ? 'is-active' : ''} onClick={() => setTab('completed')}>Finalizados <span>{groups.completed.length}</span></button></div>
    {error && <p className="admin-notice" role="status">{error}</p>}
    {loading ? <p>Cargando solicitudes…</p> : !error && visibleOrders.length === 0 ? <p className="admin-empty">No hay pedidos en esta pestaña.</p> : null}
    {visibleOrders.map(order => <article className="admin-order" key={order.id}>
      <h3>Solicitud {order.reference}</h3><p>{dateLabel(order.created_at)} · {statusNames[order.status] ?? order.status}</p>
      <dl><dt>Cliente</dt><dd>{order.customer_name}</dd><dt>Teléfono</dt><dd>{order.customer_phone}</dd>{order.delivery_address && <><dt>Dirección</dt><dd>{order.delivery_address}</dd></>}{order.notes && <><dt>Observaciones</dt><dd>{order.notes}</dd></>}</dl>
      {customerWhatsappUrl(order.customer_phone, order.reference) ? <a href={customerWhatsappUrl(order.customer_phone, order.reference) ?? undefined} target="_blank" rel="noreferrer">Contactar por WhatsApp ↗</a> : <p>Para abrir WhatsApp, el teléfono debe incluir el código internacional, por ejemplo +505.</p>}
      {order.order_request_lines.length > 0 && <><ul>{order.order_request_lines.map(line => <li key={line.id}>{line.product_name}{line.variant_label ? ` · ${line.variant_label}` : ''} · {line.quantity} × {money(line.unit_price_minor, line.currency)}</li>)}</ul><p>Total estimado: {totals(order.order_request_lines).join(' + ')}</p></>}
      {order.status === 'confirmed' && !linkedSales.has(order.id) && <><p>Registrar la venta conservará los precios de esta solicitud y descontará el inventario disponible. Si una pieza se hace por encargo, primero debes ingresar las unidades al inventario.</p><button type="button" disabled={!online || busy || loading} onClick={() => setConfirmation({ title: 'Registrar venta', description: 'Se conservarán los precios de esta solicitud y se descontarán las unidades disponibles del inventario.', confirmLabel: 'Confirmar venta', action: () => start('convert_order_to_sale', { p_order_id: order.id }, `Registrar venta de solicitud ${order.reference}`) })}>Confirmar venta y descontar inventario</button></>}
      {linkedSales.has(order.id) && <p>Venta vinculada: {linkedSales.get(order.id) === 'completed' ? 'registrada; el inventario ya fue descontado' : 'cancelada'}.</p>}
      {(transitions[order.status] ?? []).map(next => <button key={next} type="button" disabled={!online || busy || loading || (next === 'completed' && linkedSales.get(order.id) !== 'completed')} onClick={() => { if (next === 'cancelled') { const text = linkedSales.get(order.id) === 'completed' ? 'Esta solicitud tiene una venta registrada. Cancelar la solicitud NO anula la venta ni devuelve inventario. ¿Continuar?' : '¿Cancelar esta solicitud? No podrá volver a activarse desde el panel.'; if (!window.confirm(text)) return; } start('set_order_status', { p_order_id: order.id, p_expected_status: order.status, p_status: next }, `Solicitud ${order.reference}: ${statusNames[next]}`); }}>{statusNames[next]}</button>)}
      {order.status === 'confirmed' && linkedSales.get(order.id) !== 'completed' && <p>Para finalizar, debe existir una venta completada vinculada a esta solicitud.</p>}
    </article>)}
    <p>Se muestran hasta 100 solicitudes recientes. Si otro usuario cambia una solicitud, actualiza la lista antes de intentarlo de nuevo.</p>
    <AdminConfirmDialog open={!!confirmation} onOpenChange={open => { if (!open) setConfirmation(null); }} title={confirmation?.title ?? ''} description={confirmation?.description ?? ''} confirmLabel={confirmation?.confirmLabel ?? 'Confirmar'} onConfirm={() => { const action = confirmation?.action; setConfirmation(null); action?.(); }} destructive />
  </section>;
}
