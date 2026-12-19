import { useEffect, useRef, useState, type FormEvent } from 'react';
import type { CartItem } from '../domain/storefront';
import { minorUnitDivisor } from '../domain/storefront';
import { loadTurnstile, type TurnstileApi } from './turnstile';
import './order.css';

type Line = { variantId: string; quantity: number };
type RequestPayload = { requestId: string; customerName: string; customerPhone: string; deliveryAddress?: string; notes?: string; lines: Line[] };
type ResponseLine = { product_name: string; variant_label: string; quantity: number; unit_price_minor: string; currency: string };
type OrderResponse = { reference: string; status: string; lines: ResponseLine[] };
type Attempt = { payload: RequestPayload; summary: string[]; result?: OrderResponse };
let attempt: Attempt | null = null;
const warning = (event: BeforeUnloadEvent) => { event.preventDefault(); event.returnValue = ''; };
function saveAttempt(value: Attempt | null) {
  attempt = value;
  if (value && !value.result) window.addEventListener('beforeunload', warning);
  else window.removeEventListener('beforeunload', warning);
}
const rawEndpoint = import.meta.env.VITE_ORDER_ENDPOINT_URL?.trim();
const sitekey = import.meta.env.VITE_TURNSTILE_SITE_KEY?.trim();
function secureEndpoint(value: string | undefined): value is string {
  if (!value) return false;
  try { const url = new URL(value); return url.protocol === 'https:' && !url.username && !url.password && !url.search && !url.hash; } catch { return false; }
}
export const orderConfigured = secureEndpoint(rawEndpoint) && !!sitekey;
function formattedMinor(value: string, currency: string) {
  const amount = BigInt(value); const divisor = minorUnitDivisor(currency); const scale = BigInt(divisor); const digits = String(divisor).length - 1;
  const fractional = digits ? `.${String(amount % scale).padStart(digits, '0')}` : '';
  return `${currency} ${amount / scale}${fractional}`;
}
function isOrderResponse(value: unknown): value is OrderResponse {
  if (!value || typeof value !== 'object') return false;
  const data = value as OrderResponse;
  return typeof data.reference === 'string' && data.reference.length > 0 && data.reference.length <= 128 && typeof data.status === 'string' && Array.isArray(data.lines) && data.lines.length > 0 && data.lines.length <= 50 && data.lines.every(line => typeof line.product_name === 'string' && typeof line.variant_label === 'string' && Number.isInteger(line.quantity) && line.quantity > 0 && typeof line.unit_price_minor === 'string' && /^\d{1,30}$/.test(line.unit_price_minor) && /^[A-Z]{3}$/.test(line.currency));
}
function messageForOrder(value: Attempt): string {
  if (!value.result) return '';
  const { payload, result } = value;
  const totals = new Map<string, bigint>();
  const lines = result.lines.map(line => { totals.set(line.currency, (totals.get(line.currency) ?? 0n) + BigInt(line.unit_price_minor) * BigInt(line.quantity)); return `• ${line.product_name}${line.variant_label ? ` (${line.variant_label})` : ''} × ${line.quantity} — ${formattedMinor(line.unit_price_minor, line.currency)} c/u`; });
  return ['Hola Joyería Rocha, quisiera consultar mi solicitud:', `Referencia: ${result.reference}`, ...lines, `Total estimado: ${Array.from(totals, ([currency, amount]) => formattedMinor(amount.toString(), currency)).join(' + ')}`, `Nombre: ${payload.customerName}`, `Teléfono: ${payload.customerPhone}`, ...(payload.deliveryAddress ? [`Dirección: ${payload.deliveryAddress}`] : []), ...(payload.notes ? [`Notas: ${payload.notes}`] : []), 'Por favor confirmar disponibilidad, precio y opciones de pago.'].join('\n');
}
export function OrderForm({ cart, whatsappUrl, onLock }: { cart: CartItem[]; whatsappUrl: string; onLock: (locked: boolean) => void }) {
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
    if (!secureEndpoint(rawEndpoint) || !token || inFlight.current || !navigator.onLine) return;
    const phoneDigits = phone.replace(/[^0-9]/g, '');
    if (!snapshot && (!customerName.trim() || phoneDigits.length < 7 || phoneDigits.length > 15 || !/^[+0-9 ().-]+$/.test(phone.trim()))) { setError('Introduce tu nombre y un número de teléfono válido.'); return; }
    const lines = cart.map(item => ({ variantId: item.product.variantId ?? '', quantity: item.quantity }));
    if (!snapshot && new Set(cart.map(item => item.product.currency ?? 'USD')).size > 1) { setError('Para registrar la solicitud, selecciona piezas de una sola moneda. Puedes consultar las demás por separado.'); return; }
    if (!snapshot && (lines.length < 1 || lines.length > 50 || lines.some(line => !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(line.variantId) || !Number.isInteger(line.quantity) || line.quantity < 1 || line.quantity > 999) || new Set(lines.map(line => line.variantId.toLowerCase())).size !== lines.length)) { setError('Revisa la selección: admite hasta 50 variantes distintas y cantidades de 1 a 999.'); return; }
    const current = snapshot ?? { payload: { requestId: crypto.randomUUID(), customerName: customerName.trim(), customerPhone: phone.trim(), ...(address.trim() ? { deliveryAddress: address.trim() } : {}), ...(notes.trim() ? { notes: notes.trim() } : {}), lines }, summary: cart.map(({ product, quantity }) => `${product.name}${product.variantLabel ? ` (${product.variantLabel})` : ''} × ${quantity}`) };
    saveAttempt(current); setSnapshot(current); setError(''); inFlight.current = true; setSending(true);
    const controller = new AbortController(); const timeout = window.setTimeout(() => controller.abort(), 20000);
    try {
      const response = await fetch(rawEndpoint, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ ...current.payload, turnstileToken: token }), signal: controller.signal });
      if (!response.ok) throw new Error('Request failed');
      const data: unknown = await response.json();
      if (!isOrderResponse(data)) throw new Error('Unexpected response');
      const completed = { ...current, result: data }; saveAttempt(completed); setSnapshot(completed);
    } catch { setError('No se pudo confirmar la solicitud. Verifica de nuevo y reintenta sin cambiar los datos para evitar duplicados.'); }
    finally { window.clearTimeout(timeout); setToken(''); try { if (widgetId.current && api.current) api.current.reset(widgetId.current); } finally { inFlight.current = false; setSending(false); } }
  }
  if (!orderConfigured) return null;
  if (snapshot?.result) return <div className="order-form"><h2>Solicitud creada</h2><p>Tu referencia es <strong>{snapshot.result.reference}</strong>. Ahora puedes revisar el mensaje y enviarlo a la tienda por WhatsApp.</p><a className="primary-action compact" href={`${whatsappUrl}?text=${encodeURIComponent(messageForOrder(snapshot))}`} target="_blank" rel="noreferrer">Abrir mensaje en WhatsApp ↗</a><button type="button" onClick={() => { saveAttempt(null); setSnapshot(null); setName(''); setPhone(''); setAddress(''); setNotes(''); }}>Preparar otra solicitud</button></div>;
  const consultation = ['Hola Joyería Rocha, quisiera consultar estas piezas sin registrar una solicitud nueva:', ...(snapshot?.summary ?? cart.map(({ product, quantity }) => `${product.name}${product.variantLabel ? ` (${product.variantLabel})` : ''} × ${quantity}`)).map(item => `• ${item}`), ...(isLocked ? ['Intenté registrar una solicitud, pero no pude confirmar si se guardó. Por favor, ayúdenme a verificarla para evitar duplicados.'] : []), '¿Me confirman disponibilidad, precio y opciones de pago?'].join('\n');
  return <form className="order-form" onSubmit={submit}><h2>Solicitar estas piezas</h2><p>Completa tus datos para registrar la solicitud y después enviar el mensaje por WhatsApp. La tienda confirmará precios y disponibilidad.</p>{isLocked && <div role="status"><p>Estamos conservando esta solicitud para un reintento seguro. No cambies de dispositivo ni recargues la página mientras no esté confirmada. El reintento corresponde a:</p><ul>{snapshot.summary.map((item, index) => <li key={index}>{item}</li>)}</ul></div>}{error && <p role="alert">{error}</p>}
    <label>Nombre<input required maxLength={120} disabled={isLocked || sending} autoComplete="name" value={customerName} onChange={e => setName(e.target.value)} /></label><label>Teléfono<input required type="tel" maxLength={30} disabled={isLocked || sending} autoComplete="tel" value={phone} onChange={e => setPhone(e.target.value)} /></label><label>Dirección de entrega (opcional)<input maxLength={500} disabled={isLocked || sending} autoComplete="street-address" value={address} onChange={e => setAddress(e.target.value)} /></label><label>Observaciones (opcional)<textarea maxLength={1000} disabled={isLocked || sending} value={notes} onChange={e => setNotes(e.target.value)} /></label><div ref={widget} /><button className="primary-action compact" disabled={sending || !token || !online}>{sending ? 'Registrando…' : isLocked ? 'Reintentar solicitud' : 'Registrar solicitud'}</button>{isLocked && <button type="button" disabled={sending} onClick={() => { if (window.confirm('La solicitud podría haberse guardado. Consulta con la tienda antes de descartarla para evitar duplicados. ¿Descartar?')) { saveAttempt(null); setSnapshot(null); setError(''); } }}>Descartar intento</button>}<p>También puedes consultar directamente con la tienda; esta opción no registra un pedido nuevo.</p><a href={`${whatsappUrl}?text=${encodeURIComponent(consultation)}`} target="_blank" rel="noreferrer">Consultar por WhatsApp ↗</a></form>;
}

/** The retry payload remains only in memory while this tab stays open. */
export function hasOrderAttempt(): boolean { return attempt !== null; }
