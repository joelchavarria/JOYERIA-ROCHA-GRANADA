import { useCallback, useEffect, useState, type FormEvent } from 'react';
import type { Session } from '@supabase/supabase-js';
import { adminClient } from './client';
import { CatalogManager } from './CatalogManager';
import { OrdersPanel } from './OrdersPanel';
import { SalesPanel } from './SalesPanel';
import { InventoryHistory } from './InventoryHistory';
import { StoreSettings } from './StoreSettings';
import './admin.css';

type Variant = { id: string; color: string | null; size: string | null; stock_quantity: number; price_minor: number; currency: string; active: boolean; products: { name: string } | null };
type OperationName = 'adjust_inventory' | 'register_quick_sale' | 'save_product' | 'save_variant' | 'set_order_status' | 'convert_order_to_sale' | 'set_product_photos' | 'set_product_publication' | 'save_category';
type Pending = { id: string; actor: string; name: OperationName; args: Record<string, unknown>; description: string };
const pendingKey = 'rocha-admin-pending-v1';
function readPending(): Pending | null { try { const value = localStorage.getItem(pendingKey); return value ? JSON.parse(value) as Pending : null; } catch { return null; } }
function describe(variant: Variant) { return [variant.products?.name ?? 'Producto', variant.color, variant.size].filter(Boolean).join(' · '); }

export function AdminApp() {
  const [session, setSession] = useState<Session | null>(null);
  const [loadingSession, setLoadingSession] = useState(true);
  const [online, setOnline] = useState(navigator.onLine);
  const [email, setEmail] = useState(''); const [password, setPassword] = useState('');
  const [variants, setVariants] = useState<Variant[]>([]); const [selected, setSelected] = useState('');
  const [delta, setDelta] = useState(''); const [reason, setReason] = useState(''); const [quantity, setQuantity] = useState('1');
  const [message, setMessage] = useState(''); const [busy, setBusy] = useState(false); const [pending, setPending] = useState<Pending | null>(readPending);
  const [catalogVersion, setCatalogVersion] = useState(0);
  useEffect(() => { const update = () => setOnline(navigator.onLine); window.addEventListener('online', update); window.addEventListener('offline', update); return () => { window.removeEventListener('online', update); window.removeEventListener('offline', update); }; }, []);
  useEffect(() => {
    if (!adminClient) { setLoadingSession(false); return; }
    const client = adminClient;
    void client.auth.getSession().then(({ data }) => { setSession(data.session); setLoadingSession(false); });
    const { data } = client.auth.onAuthStateChange((_event, value) => { setSession(value); setLoadingSession(false); });
    return () => data.subscription.unsubscribe();
  }, []);
  const refresh = useCallback(async () => {
    if (!adminClient || !online) return;
    const { data, error } = await adminClient.from('product_variants').select('id,color,size,stock_quantity,price_minor,currency,active,products(name)').order('created_at', { ascending: false });
    if (error) { setMessage('No se pudo cargar el inventario. Verifica el acceso de esta cuenta.'); return; }
    setVariants((data ?? []) as unknown as Variant[]);
  }, [online]);
  useEffect(() => { if (session && online) void refresh(); }, [session, online, refresh]);
  async function login(event: FormEvent) {
    event.preventDefault(); if (!adminClient || !online || busy) return;
    setBusy(true); setMessage('');
    const { error } = await adminClient.auth.signInWithPassword({ email, password });
    setPassword(''); setBusy(false); if (error) setMessage('No fue posible iniciar sesión. Revisa tus datos o la conexión.');
  }
  async function run(operation: Pending) {
    if (!adminClient || !session || !online || busy || operation.actor !== session.user.id) return;
    setBusy(true); setMessage('');
    try {
      localStorage.setItem(pendingKey, JSON.stringify(operation)); setPending(operation);
      const isInventoryOperation = operation.name === 'adjust_inventory' || operation.name === 'register_quick_sale' || operation.name === 'convert_order_to_sale';
      const { error } = await adminClient.rpc(operation.name, isInventoryOperation ? { ...operation.args, p_request_id: operation.id } : operation.args);
      if (error && ['set_order_status', 'set_product_photos', 'set_product_publication'].includes(operation.name) && error.code === '40001') {
        localStorage.removeItem(pendingKey); setPending(null); setCatalogVersion(value => value + 1);
        setMessage('Los datos cambiaron en otra sesión. Actualizamos la información para que la revises antes de volver a intentarlo.'); return;
      }
      if (error) { setMessage('No se confirmó la operación. Puedes reintentarla con la misma referencia; verifica permisos, datos y conexión.'); return; }
      localStorage.removeItem(pendingKey); setPending(null); setMessage('Operación registrada correctamente.'); setCatalogVersion(value => value + 1); await refresh();
    } catch { setMessage('No se pudo confirmar la operación. Reintenta con la misma referencia cuando haya conexión.'); }
    finally { setBusy(false); }
  }
  function start(name: Pending['name'], args: Record<string, unknown>, description: string) {
    if (!session || !online || busy) return;
    if (pending) { setMessage('Hay una operación sin confirmar. Resuélvela antes de registrar otra.'); return; }
    void run({ id: crypto.randomUUID(), actor: session.user.id, name, args, description });
  }
  function inventory(event: FormEvent) {
    event.preventDefault(); const n = Number(delta);
    if (!selected || !Number.isSafeInteger(n) || n === 0 || n < -2147483648 || n > 2147483647 || !reason.trim()) { setMessage('Selecciona una variante, una cantidad entera válida distinta de cero y un motivo.'); return; }
    start('adjust_inventory', { p_variant_id: selected, p_delta: n, p_reason: reason.trim() }, `Ajuste ${n > 0 ? '+' : ''}${n} · ${reason.trim()}`);
  }
  function sale(event: FormEvent) {
    event.preventDefault(); const n = Number(quantity);
    if (!selected || !Number.isSafeInteger(n) || n < 1 || n > 999999) { setMessage('Selecciona una variante y una cantidad válida.'); return; }
    start('register_quick_sale', { p_lines: [{ variant_id: selected, quantity: n }] }, `Venta rápida · ${n} unidad(es)`);
  }
  return <main className="admin-shell"><header><div><p>JOYERÍA ROCHA</p><h1>Gestión de la tienda</h1></div>{session && <button onClick={() => void adminClient?.auth.signOut()} type="button">Cerrar sesión</button>}</header>
    {!online && <p className="admin-notice" role="status">Sin conexión. Conéctate para consultar o registrar cambios.</p>}
    {message && <p className="admin-notice" role="status">{message}</p>}
    {!adminClient ? <section><h2>Configuración pendiente</h2><p>El panel aún no está conectado al servicio de la tienda.</p></section> : loadingSession ? <p>Comprobando sesión…</p> : !session ? <section><h2>Acceso privado</h2><p>Ingresa con una cuenta autorizada para administrar la tienda.</p><form onSubmit={login}><label>Correo<input type="email" autoComplete="username" required value={email} onChange={e => setEmail(e.target.value)} /></label><label>Contraseña<input type="password" autoComplete="current-password" required value={password} onChange={e => setPassword(e.target.value)} /></label><button disabled={!online || busy}>Ingresar</button></form></section> : <>
      <p className="admin-intro">Inventario y ventas rápidas. Los permisos se comprueban en el servidor al realizar cada operación.</p>
      {pending && <section className="admin-pending"><h2>Operación sin confirmar</h2><p>{pending.description}</p><p>Referencia: {pending.id}</p><p>Reintenta con la misma referencia para evitar duplicados. Si aparece un error, verifica el historial antes de descartarla.</p><button type="button" disabled={!online || busy || pending.actor !== session.user.id} onClick={() => void run(pending)}>Reintentar operación</button><button type="button" onClick={() => { if (window.confirm('Descarta solo después de verificar que la operación no se registró. Si se registró, crear otra puede duplicarla. ¿Descartar?')) { localStorage.removeItem(pendingKey); setPending(null); } }}>Descartar referencia</button></section>}
      <section><h2>Inventario</h2><button type="button" disabled={!online} onClick={() => void refresh()}>Actualizar</button>{variants.length === 0 ? <p>No hay variantes disponibles para esta cuenta.</p> : <><label>Variante<select value={selected} onChange={e => setSelected(e.target.value)}><option value="">Selecciona una pieza</option>{variants.map(v => <option key={v.id} value={v.id}>{describe(v)} — {v.stock_quantity} disponibles</option>)}</select></label><form onSubmit={inventory}><h3>Movimiento</h3><label>Cantidad a sumar o restar<input type="number" step="1" required value={delta} onChange={e => setDelta(e.target.value)} placeholder="Ej. 3 o -1" /></label><label>Motivo<input required maxLength={500} value={reason} onChange={e => setReason(e.target.value)} /></label><button disabled={!online || busy || !!pending}>Registrar movimiento</button></form><form onSubmit={sale}><h3>Venta rápida</h3><p>El precio se toma de la base de datos y se descontará el inventario al registrar la venta.</p><label>Cantidad<input type="number" min="1" max="999999" required value={quantity} onChange={e => setQuantity(e.target.value)} /></label><button disabled={!online || busy || !!pending}>Registrar venta</button></form></>}</section>
      <CatalogManager online={online} busy={busy || !!pending} start={start} version={catalogVersion} />
      <OrdersPanel online={online} busy={busy || !!pending} version={catalogVersion} start={start} />
      <SalesPanel online={online} version={catalogVersion} />
      <InventoryHistory online={online} version={catalogVersion} />
      <StoreSettings online={online} />
    </>}
  </main>;
}
