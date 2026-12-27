import { useEffect, useRef, useState, type FormEvent } from 'react';
import type { CartItem } from '../domain/storefront';
import { minorUnitDivisor } from '../domain/storefront';
import { loadTurnstile, type TurnstileApi } from './turnstile';
import { isOrderResponse, loadAttempt, persistAttempt, type Attempt } from './attemptStorage';
import { orderFailureMessage } from './requestErrors';
import './order.css';

function restoredAttempt(): Attempt | null {
  try { return loadAttempt(window.sessionStorage); } catch { return null; }
}
let attempt: Attempt | null = restoredAttempt();
const warning = (event: BeforeUnloadEvent) => { event.preventDefault(); event.returnValue = ''; };
if (attempt && !attempt.result) window.addEventListener('beforeunload', warning);
function saveAttempt(value: Attempt | null): boolean {
  try { if (!persistAttempt(window.sessionStorage, value)) return false; } catch { return false; }
  attempt = value;
  if (value && !value.result) window.addEventListener('beforeunload', warning);
  else window.removeEventListener('beforeunload', warning);
  return true;
}
const rawEndpoint = import.meta.env.VITE_ORDER_ENDPOINT_URL?.trim();
const sitekey = import.meta.env.VITE_TURNSTILE_SITE_KEY?.trim();
function secureEndpoint(value: string | undefined): value is string {
  if (!value) return false;
  try { const url = new URL(value); return url.protocol === 'https:' && !url.username && !url.password && !url.search && !url.hash; } catch { return false; }
}
// Turnstile is optional; the deployed order service always enforces server-side limits.
export const orderConfigured = secureEndpoint(rawEndpoint);
function formattedMinor(value: string, currency: string) {
  const amount = BigInt(value); const divisor = minorUnitDivisor(currency); const scale = BigInt(divisor); const digits = String(divisor).length - 1;
  const fractional = digits ? `.${String(amount % scale).padStart(digits, '0')}` : '';
  return `${currency} ${amount / scale}${fractional}`;
}
function messageForOrder(value: Attempt): string {
  if (!value.result) return '';
  const { payload, result } = value;
  const totals = new Map<string, bigint>();
  const lines = result.lines.map((line, index) => {
    totals.set(line.currency, (totals.get(line.currency) ?? 0n) + BigInt(line.unit_price_minor) * BigInt(line.quantity));
    return [`${index + 1}. ${line.product_name}`, ...(line.variant_label ? [`   Variante: ${line.variant_label}`] : []), `   Cantidad: ${line.quantity} · Precio: ${formattedMinor(line.unit_price_minor, line.currency)} c/u`];
  }).flat();
  return [
    '*SOLICITUD DE PEDIDO*',
    'Hola Joyería Rocha 👋',
    `*Referencia:* ${result.reference}`,
    '',
    '*DETALLE DE LA SOLICITUD*',
    ...lines,
    '',
    `*TOTAL ESTIMADO:* ${Array.from(totals, ([currency, amount]) => formattedMinor(amount.toString(), currency)).join(' + ')}`,
    '',
    '*DATOS DEL CLIENTE*',
    `Nombre: ${payload.customerName}`,
    `Teléfono: ${payload.customerPhone}`,
    ...(payload.deliveryAddress ? [`Dirección: ${payload.deliveryAddress}`] : []),
    ...(payload.notes ? [`Notas: ${payload.notes}`] : []),
    '',
    '¿Podrían confirmar disponibilidad, precio final y opciones de pago?'
  ].join('\n');
}
export function OrderForm({ cart, whatsappUrl, onLock, onOrderSaved }: { cart: CartItem[]; whatsappUrl: string; onLock: (locked: boolean) => void; onOrderSaved?: () => void }) {
  const [snapshot, setSnapshot] = useState<Attempt | null>(attempt); const [customerName, setName] = useState(attempt?.payload.customerName ?? ''); const [phone, setPhone] = useState(attempt?.payload.customerPhone ?? ''); const [address, setAddress] = useState(attempt?.payload.deliveryAddress ?? ''); const [notes, setNotes] = useState(attempt?.payload.notes ?? '');
  const [token, setToken] = useState(''); const [error, setError] = useState(''); const [sending, setSending] = useState(false); const inFlight = useRef(false);
  const [online, setOnline] = useState(navigator.onLine);
  const widget = useRef<HTMLDivElement>(null); const widgetId = useRef<string | null>(null); const api = useRef<TurnstileApi | null>(null);
  const isLocked = !!snapshot && !snapshot.result;
  useEffect(() => { const update = () => setOnline(navigator.onLine); window.addEventListener('online', update); window.addEventListener('offline', update); return () => { window.removeEventListener('online', update); window.removeEventListener('offline', update); }; }, []);
  useEffect(() => { onLock(isLocked); return () => onLock(false); }, [isLocked, onLock]);
  useEffect(() => {
    if (!sitekey || snapshot?.result) return;
    let cancelled = false;
    void loadTurnstile().then(client => {
      if (cancelled || !widget.current || !sitekey) return;
      api.current = client;
      widgetId.current = client.render(widget.current, { sitekey, action: 'order_request', callback: setToken, 'expired-callback': () => setToken(''), 'error-callback': () => { setToken(''); setError('No se pudo completar la verificación. Inténtalo de nuevo más tarde.'); return true; } });
    }).catch(() => { if (!cancelled) setError('No se pudo cargar la verificación. Inténtalo de nuevo más tarde.'); });
    return () => { cancelled = true; if (widgetId.current && api.current) api.current.remove(widgetId.current); widgetId.current = null; api.current = null; };
  }, [!!snapshot?.result]);
  async function submit(event: FormEvent) {
    event.preventDefault();
    if (!secureEndpoint(rawEndpoint) || (sitekey && !token) || inFlight.current || !navigator.onLine || snapshot?.result) return;
    const phoneDigits = phone.replace(/[^0-9]/g, '');
    if (!snapshot && (!customerName.trim() || phoneDigits.length < 7 || phoneDigits.length > 15 || !/^[+0-9 ().-]+$/.test(phone.trim()))) { setError('Introduce tu nombre y un número de teléfono válido.'); return; }
    const lines = cart.map(item => ({ variantId: item.product.variantId ?? '', quantity: item.quantity }));
    if (!snapshot && new Set(cart.map(item => item.product.currency ?? 'USD')).size > 1) { setError('Para registrar la solicitud, selecciona piezas de una sola moneda. Puedes consultar las demás por separado.'); return; }
    if (!snapshot && (lines.length < 1 || lines.length > 50 || lines.some(line => !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(line.variantId) || !Number.isInteger(line.quantity) || line.quantity < 1 || line.quantity > 999) || new Set(lines.map(line => line.variantId.toLowerCase())).size !== lines.length)) { setError('Revisa la selección: admite hasta 50 variantes distintas y cantidades de 1 a 999.'); return; }
    const current = snapshot ?? { payload: { requestId: crypto.randomUUID(), customerName: customerName.trim(), customerPhone: phone.trim(), ...(address.trim() ? { deliveryAddress: address.trim() } : {}), ...(notes.trim() ? { notes: notes.trim() } : {}), lines }, summary: cart.map(({ product, quantity }) => `${product.name}${product.variantLabel ? ` (${product.variantLabel})` : ''} × ${quantity}`) };
    if (!saveAttempt(current)) { setError('No pudimos guardar el intento en esta pestaña. Permite el almacenamiento de sesión para registrar la solicitud sin duplicarla.'); return; }
    setSnapshot(current); setError(''); inFlight.current = true; setSending(true);
    const controller = new AbortController(); const timeout = window.setTimeout(() => controller.abort(), 20000);
    try {
      const response = await fetch(rawEndpoint, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ ...current.payload, ...(sitekey ? { turnstileToken: token } : {}) }), signal: controller.signal, credentials: 'omit', cache: 'no-store', redirect: 'error' });
      if (!response.ok) { setError(orderFailureMessage(response.status, response.headers.get('retry-after'))); return; }
      const data: unknown = await response.json();
      if (!isOrderResponse(data)) throw new Error('Unexpected response');
      const completed = { ...current, result: data };
      if (!saveAttempt(completed)) { attempt = completed; window.removeEventListener('beforeunload', warning); }
      // The order is now idempotently persisted in Supabase. Clear this cart so
      // a successful purchase never remains as if it were still pending.
      onOrderSaved?.();
      setSnapshot(completed);
    } catch { setError(orderFailureMessage()); }
    finally { window.clearTimeout(timeout); setToken(''); try { if (widgetId.current && api.current) api.current.reset(widgetId.current); } finally { inFlight.current = false; setSending(false); } }
  }
  if (!orderConfigured) return null;
  if (snapshot?.result) return <div className="order-form"><h2>Pedido guardado</h2><p role="status">Tu solicitud <strong>{snapshot.result.reference}</strong> ya está guardada en el panel de la tienda. Ahora puedes revisar el mensaje y enviarlo por WhatsApp.</p><ul>{snapshot.result.lines.map((line, index) => <li key={index}>{line.product_name}{line.variant_label ? ` · ${line.variant_label}` : ''} × {line.quantity} — {formattedMinor(line.unit_price_minor, line.currency)} c/u</li>)}</ul><p>Aún no se ha enviado ningún mensaje ni se ha descontado inventario. La tienda confirmará la venta y disponibilidad contigo.</p>{whatsappUrl ? <a className="primary-action compact" href={`${whatsappUrl}?text=${encodeURIComponent(messageForOrder(snapshot))}`} target="_blank" rel="noreferrer">Abrir mensaje en WhatsApp ↗</a> : <p>WhatsApp no está disponible. Conserva la referencia y consulta con la tienda.</p>}<p>Los datos y la referencia se conservan temporalmente en esta pestaña hasta preparar otra solicitud o cerrar la pestaña; el navegador podría restaurarlos al recuperar una sesión.</p>{error && <p role="alert">{error}</p>}<button type="button" onClick={() => { if (!saveAttempt(null)) { setError('No se pudieron borrar los datos guardados en esta pestaña.'); return; } setSnapshot(null); setName(''); setPhone(''); setAddress(''); setNotes(''); }}>Preparar otra solicitud</button></div>;
  return <form className="order-form" onSubmit={submit}><h2>Solicitar estas piezas</h2><p>Completa tus datos para registrar la solicitud y después enviar el mensaje por WhatsApp. La tienda confirmará precios y disponibilidad.</p><p>Para permitir un reintento sin duplicados, los datos de la solicitud se guardan temporalmente en esta pestaña hasta descartarla, preparar otra o cerrar la pestaña. El navegador podría restaurarlos al recuperar una sesión.</p>{isLocked && <div role="status"><p>Estamos conservando esta solicitud en esta pestaña para reintentarla sin duplicados, incluso si recargas. No cambies de dispositivo ni cierres esta pestaña hasta confirmarla. El reintento corresponde a:</p><ul>{snapshot.summary.map((item, index) => <li key={index}>{item}</li>)}</ul></div>}{error && <p role="alert">{error}</p>}
    <label>Nombre<input required maxLength={120} disabled={isLocked || sending} autoComplete="name" value={customerName} onChange={e => setName(e.target.value)} /></label><label>Teléfono (incluye código de país, por ejemplo +505)<input required type="tel" maxLength={30} disabled={isLocked || sending} autoComplete="tel" value={phone} onChange={e => setPhone(e.target.value)} /></label><label>Dirección de entrega (opcional)<input maxLength={500} disabled={isLocked || sending} autoComplete="street-address" value={address} onChange={e => setAddress(e.target.value)} /></label><label>Observaciones (opcional)<textarea maxLength={1000} disabled={isLocked || sending} value={notes} onChange={e => setNotes(e.target.value)} /></label><div ref={widget} />{!online && <p role="status">Sin conexión. Conéctate para guardar o reintentar tu solicitud.</p>}<button className="primary-action compact" disabled={sending || (!!sitekey && !token) || !online}>{sending ? 'Registrando…' : isLocked ? 'Reintentar solicitud' : 'Registrar solicitud'}</button>{isLocked && <button type="button" disabled={sending} onClick={() => { if (window.confirm('La solicitud podría haberse guardado. Consulta con la tienda antes de descartarla para evitar duplicados. ¿Descartar?')) { if (!saveAttempt(null)) { setError('No se pudieron borrar los datos guardados en esta pestaña.'); return; } setSnapshot(null); setError(''); } }}>Descartar intento</button>}</form>;
}

/** The retry payload is retained in this tab’s session storage. */
export function hasOrderAttempt(): boolean { return attempt !== null; }
