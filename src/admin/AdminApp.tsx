import { useStoreBranding } from "../features/branding/hooks/useStoreBranding";
import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { LayoutDashboard, Gem, Boxes, ClipboardList, ReceiptText, Settings, LogOut, ArrowUpRight, ArrowRight, Plus, PackageCheck, CircleAlert } from 'lucide-react';
import type { Session } from '@supabase/supabase-js';
import { adminClient } from '../lib/supabase/adminClient';
import { CatalogManager } from './CatalogManager';
import { OrdersPanel } from './OrdersPanel';
import { SalesPanel } from '../features/sales/components/SalesPanel';
import { InventoryHistory } from './InventoryHistory';
import { StoreSettings } from './StoreSettings';
import { BrandLogo } from '../components/BrandLogo';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '../components/ui/dialog';
import { Toaster, toast } from 'sonner';
import { AdminConfirmDialog } from './AdminConfirmDialog';
import './admin.css';

type Variant = { id: string; product_id: string; color: string | null; size: string | null; stock_quantity: number; price_minor: number; currency: string; active: boolean; products: { name: string } | null };
type OperationName = 'adjust_inventory' | 'register_quick_sale' | 'save_product' | 'save_variant' | 'set_order_status' | 'convert_order_to_sale' | 'set_product_photos' | 'set_product_publication' | 'save_category';
type Pending = { id: string; actor: string; name: OperationName; args: Record<string, unknown>; description: string };
const pendingKey = 'rocha-admin-pending-v1';
function readPending(): Pending | null { try { const value = localStorage.getItem(pendingKey); return value ? JSON.parse(value) as Pending : null; } catch { return null; } }
type AdminSection = 'overview' | 'products' | 'inventory' | 'orders' | 'sales' | 'settings';
const sections = [
  { id: 'overview', label: 'Resumen', icon: LayoutDashboard, description: 'Una mirada a tu tienda' },
  { id: 'products', label: 'Productos', icon: Gem, description: 'Cuida cada detalle de tu colección' },
  { id: 'inventory', label: 'Inventario', icon: Boxes, description: 'Existencias y movimientos de tus piezas' },
  { id: 'orders', label: 'Pedidos', icon: ClipboardList, description: 'Acompaña cada solicitud hasta la venta' },
  { id: 'sales', label: 'Ventas', icon: ReceiptText, description: 'Registra ventas y consulta tus comprobantes' },
  { id: 'settings', label: 'Ajustes', icon: Settings, description: 'La información y el contacto de tu negocio' },
] as const;
function describe(variant: Variant) { return [variant.products?.name ?? 'Producto', variant.color, variant.size].filter(Boolean).join(' · '); }

export function AdminApp() {
  const brand = useStoreBranding();
  const [session, setSession] = useState<Session | null>(null);
  const [loadingSession, setLoadingSession] = useState(true);
  const [online, setOnline] = useState(navigator.onLine);
  const [email, setEmail] = useState(''); const [password, setPassword] = useState('');
  const [variants, setVariants] = useState<Variant[]>([]); const [selected, setSelected] = useState('');
  const [delta, setDelta] = useState(''); const [movementMode, setMovementMode] = useState<'entry' | 'exit'>('entry'); const [reason, setReason] = useState(''); const [quantity, setQuantity] = useState('1');
  const [movementDialogOpen, setMovementDialogOpen] = useState(false);
  const [message, setMessage] = useState(''); const [busy, setBusy] = useState(false); const [pending, setPending] = useState<Pending | null>(readPending);
  const [catalogVersion, setCatalogVersion] = useState(0);
  const [catalogBusy, setCatalogBusy] = useState(false);
  const [catalogPhotosPending, setCatalogPhotosPending] = useState(false);
  const [confirmation, setConfirmation] = useState<{ title: string; description: string; confirmLabel: string; action: () => void } | null>(null);
  function logout() {
    if (busy || catalogBusy) return;
    if (catalogPhotosPending) { setConfirmation({ title: 'Cerrar sesión', description: 'Hay fotos seleccionadas sin terminar de guardar. Si cierras sesión perderás esa selección.', confirmLabel: 'Cerrar sesión', action: () => void adminClient?.auth.signOut() }); return; }
    void adminClient?.auth.signOut();
  }
  const [section, setSection] = useState<AdminSection>('overview');
  const [inventoryLoaded, setInventoryLoaded] = useState(false);
  const currentSection = sections.find(item => item.id === section)!;
  const activeVariants = variants.filter(variant => variant.active);
  const lowStock = activeVariants.filter(variant => variant.stock_quantity <= 3).sort((a, b) => a.stock_quantity - b.stock_quantity);
  const availableUnits = activeVariants.reduce((total, variant) => total + variant.stock_quantity, 0);
  useEffect(() => { setMessage(''); }, [section]);
  const selectVariant = <label>Pieza o variante<select value={selected} onChange={event => setSelected(event.target.value)}><option value="">Selecciona una pieza</option>{variants.map(variant => <option key={variant.id} value={variant.id}>{describe(variant)} — {variant.stock_quantity} disponibles</option>)}</select></label>;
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
    const { data, error } = await adminClient.from('product_variants').select('id,product_id,color,size,stock_quantity,price_minor,currency,active,products(name)').order('created_at', { ascending: false });
    if (error) { setInventoryLoaded(false); setMessage('No se pudo cargar el inventario. Verifica el acceso de esta cuenta.'); return; }
    setVariants((data ?? []) as unknown as Variant[]); setInventoryLoaded(true);
  }, [online]);
  useEffect(() => { if (session && online) void refresh(); }, [session, online, refresh]);
  async function login(event: FormEvent) {
    event.preventDefault(); if (!adminClient || !online || busy) return;
    setBusy(true); setMessage('');
    const { error } = await adminClient.auth.signInWithPassword({ email, password });
    setPassword(''); setBusy(false); if (error) setMessage('No fue posible iniciar sesión. Revisa tus datos o la conexión.');
  }
  async function run(operation: Pending) {
    if (!adminClient || !session || !online || busy || catalogBusy || operation.actor !== session.user.id) return;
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
      localStorage.removeItem(pendingKey); setPending(null); setMessage(operation.name === 'save_product' ? 'Producto guardado correctamente.' : 'Operación registrada correctamente.'); toast.success(operation.name === 'save_product' ? 'Producto guardado' : 'Operación completada'); setCatalogVersion(value => value + 1); await refresh();
    } catch { setMessage('No se pudo confirmar la operación. Reintenta con la misma referencia cuando haya conexión.'); }
    finally { setBusy(false); }
  }
  function start(name: Pending['name'], args: Record<string, unknown>, description: string) {
    if (!session || !online || busy || catalogBusy) return;
    if (pending) { setMessage('Hay una operación sin confirmar. Resuélvela antes de registrar otra.'); return; }
    void run({ id: crypto.randomUUID(), actor: session.user.id, name, args, description });
  }
  function inventory(event: FormEvent) {
    event.preventDefault(); const amount = Number(delta); const n = movementMode === 'entry' ? amount : -amount;
    if (!selected || !Number.isSafeInteger(amount) || amount < 1 || amount > 2147483647 || !reason.trim()) { setMessage('Selecciona una pieza, una cantidad entera mayor que cero y un motivo.'); return; }
    start('adjust_inventory', { p_variant_id: selected, p_delta: n, p_reason: reason.trim() }, `Ajuste ${n > 0 ? '+' : ''}${n} · ${reason.trim()}`);
  }
  function sale(event: FormEvent) {
    event.preventDefault(); const n = Number(quantity);
    if (!selected || !Number.isSafeInteger(n) || n < 1 || n > 999999) { setMessage('Selecciona una variante y una cantidad válida.'); return; }
    start('register_quick_sale', { p_lines: [{ variant_id: selected, quantity: n }] }, `Venta rápida · ${n} unidad(es)`);
  }
  return <main className={`admin-shell${session ? '' : ' admin-shell-login'}`}><Toaster position="top-right" richColors closeButton />
    <header className="admin-topbar"><a className="admin-brand" href="/" aria-label={`${brand.name}, ver tienda`}><BrandLogo className="admin-brand-logo" size={64} /><span className="admin-brand-copy"><strong>{brand.name}</strong><small>ADMINISTRACIÓN</small></span></a><div className="admin-topbar-actions"><span className={`admin-connection${online ? '' : ' offline'}`}><i />{online ? 'En línea' : 'Sin conexión'}</span><a href="/" target="_blank" rel="noreferrer">Ver tienda <ArrowUpRight size={15} /></a>{session && <button className="admin-mobile-signout" type="button" aria-label="Cerrar sesión" disabled={busy || catalogBusy} onClick={logout}><LogOut size={18} /></button>}</div></header>
    <div className="admin-layout">
      {session && <aside className="admin-sidebar"><p className="admin-nav-label">TU NEGOCIO</p><nav aria-label="Administración">{sections.map(item => <button key={item.id} type="button" className={section === item.id ? 'is-active' : ''} aria-current={section === item.id ? 'page' : undefined} onClick={() => setSection(item.id)}><item.icon size={19} strokeWidth={1.7} /><span>{item.label}</span>{section === item.id && <span className="admin-nav-dot" />}</button>)}</nav><div className="admin-sidebar-footer"><div className="admin-account"><span className="admin-avatar">{(session.user.email?.[0] ?? 'R').toUpperCase()}</span><div><strong>Mi cuenta</strong><small>{session.user.email}</small></div></div><button className="admin-signout" type="button" disabled={busy || catalogBusy} onClick={logout}><LogOut size={16} />Cerrar sesión</button></div></aside>}
      <div className="admin-workspace">
        {session && <header className="admin-page-heading"><div><p className="admin-eyebrow">GESTIÓN DE LA TIENDA</p><h1>{currentSection.label}</h1><p>{currentSection.description}</p></div><span className="admin-date">{new Intl.DateTimeFormat('es-NI', { day: 'numeric', month: 'long', year: 'numeric' }).format(new Date())}</span></header>}
        {!online && <p className="admin-notice" role="status">Sin conexión. Conéctate para consultar o registrar cambios.</p>}
        {message && <p className="admin-notice" role="status">{message}</p>}
        {!adminClient ? <section><h1>Configuración pendiente</h1><p>El panel aún no está conectado al servicio de la tienda.</p></section> : loadingSession ? <p role="status">Comprobando sesión…</p> : !session ? <section className="admin-login-card"><BrandLogo className="admin-login-logo" size={96} /><p className="admin-eyebrow">BIENVENIDA A TU ESPACIO</p><h1>El cuidado de tu negocio,<br />en un solo lugar.</h1><p>Ingresa a la administración de {brand.name}.</p><form onSubmit={login} aria-busy={busy}><label>Correo electrónico<input type="email" autoComplete="username" required value={email} onChange={e => setEmail(e.target.value)} placeholder="tu@correo.com" /></label><label>Contraseña<input type="password" autoComplete="current-password" required value={password} onChange={e => setPassword(e.target.value)} placeholder="Tu contraseña" /></label><button disabled={!online || busy}>{busy ? 'Ingresando…' : 'Ingresar al panel'}<ArrowRight size={17} /></button></form><p className="admin-login-footnote">Acceso exclusivo para cuentas autorizadas.</p></section> : <>
          {pending && <section className="admin-pending" aria-busy={busy}><h2>Operación por confirmar</h2><p>{pending.description}</p><p>Comprueba el historial o reintenta para confirmar el resultado sin repetir el movimiento.</p><details><summary>Ver referencia</summary><p>{pending.id}</p></details><button type="button" disabled={!online || busy || pending.actor !== session.user.id} onClick={() => void run(pending)}>Reintentar operación</button><button className="admin-button-secondary" type="button" disabled={busy} onClick={() => setConfirmation({ title: 'Descartar referencia', description: 'Hazlo solo después de verificar que la operación no se registró. Si ya se registró, crear otra podría duplicarla.', confirmLabel: 'Descartar referencia', action: () => { localStorage.removeItem(pendingKey); setPending(null); } })}>Descartar referencia</button></section>}
          <div hidden={section !== 'overview'} data-admin-panel="overview">
            <div className="admin-stat-grid"><article className="admin-stat"><span><Gem size={19} />Variantes activas</span><strong>{inventoryLoaded ? activeVariants.length : '—'}</strong><p>Opciones disponibles en tu colección</p></article><article className="admin-stat"><span><PackageCheck size={19} />Unidades en inventario</span><strong>{inventoryLoaded ? availableUnits.toLocaleString('es-NI') : '—'}</strong><p>Existencias de las variantes activas</p></article><article className="admin-stat"><span><CircleAlert size={19} />Por reponer</span><strong>{inventoryLoaded ? lowStock.length : '—'}</strong><p>Variantes con 3 unidades o menos</p></article></div>
            <section className="admin-welcome"><div><p className="admin-eyebrow">CADA DETALLE CUENTA</p><h2>Tu próxima venta<br />empieza con una pieza.</h2><p>Organiza tu colección, revisa los pedidos y mantén tus existencias al día.</p><button type="button" onClick={() => setSection('products')}><Plus size={17} />Gestionar productos</button></div><BrandLogo className="admin-welcome-logo" size={124} /></section>
            <div className="admin-overview-grid"><section><div className="admin-section-title"><h2>Atajos de tu tienda</h2></div><div className="admin-shortcuts"><button type="button" onClick={() => setSection('orders')}><ClipboardList size={21} /><span><strong>Revisar pedidos</strong><small>Continúa la conversación y registra la venta</small></span><ArrowRight size={17} /></button><button type="button" onClick={() => setSection('sales')}><ReceiptText size={21} /><span><strong>Registrar una venta</strong><small>Guarda el detalle y actualiza el inventario</small></span><ArrowRight size={17} /></button><button type="button" onClick={() => setSection('settings')}><Settings size={21} /><span><strong>Datos y WhatsApp</strong><small>Personaliza el contacto de tu negocio</small></span><ArrowRight size={17} /></button></div></section><section><div className="admin-section-title"><h2>Atención al inventario</h2><button className="admin-button-text" type="button" onClick={() => setSection('inventory')}>Ver todo <ArrowUpRight size={15} /></button></div>{!inventoryLoaded ? <p>El resumen aparecerá cuando cargue el inventario.</p> : lowStock.length === 0 ? <div className="admin-empty"><PackageCheck size={28} /><p>{activeVariants.length ? 'Tus variantes activas tienen más de 3 unidades.' : 'Agrega tu primera pieza para comenzar a organizar el inventario.'}</p></div> : <ul className="admin-stock-list">{lowStock.slice(0, 5).map(variant => <li key={variant.id}><span>{describe(variant)}</span><strong className={variant.stock_quantity === 0 ? 'is-empty' : ''}>{variant.stock_quantity} ud.</strong></li>)}</ul>}</section></div>
          </div>
          <div hidden={section !== 'products'} data-admin-panel="products" aria-busy={catalogBusy}><CatalogManager online={online} busy={busy || !!pending || catalogBusy} start={start} version={catalogVersion} onUploadBusy={setCatalogBusy} onPhotoPending={setCatalogPhotosPending} /></div>
          <div hidden={section !== 'inventory'} data-admin-panel="inventory"><section><div className="admin-section-title"><div><h2>Existencias</h2><p>Consulta el stock de cada color y talla.</p></div><button className="admin-button-secondary" type="button" disabled={!online} onClick={() => void refresh()}>Actualizar</button></div>{variants.length === 0 ? <div className="admin-empty"><Boxes size={30} /><p>Aún no hay variantes para mostrar. Crea un producto y sus opciones en Productos.</p><button type="button" onClick={() => setSection('products')}>Ir a productos</button></div> : <><p className="admin-table-hint">Desliza la tabla para ver todas las columnas.</p><div className="admin-table-scroll" tabIndex={0} role="region" aria-label="Inventario por variante"><table className="admin-stock-table"><thead><tr><th>Pieza / variante</th><th>Disponibles</th><th>Estado</th></tr></thead><tbody>{variants.map(variant => <tr key={variant.id}><td>{describe(variant)}</td><td><strong>{variant.stock_quantity}</strong></td><td><span className={`admin-badge${variant.active ? '' : ' muted'}`}>{variant.active ? 'Activa' : 'Inactiva'}</span></td></tr>)}</tbody></table></div></>}</section><section className="admin-movement-card"><h2>Actualizar existencias</h2><p>Registra una entrada o una salida desde un formulario guiado.</p><div className="admin-movement-actions" role="group" aria-label="Tipo de movimiento"><button type="button" className={movementMode === 'entry' ? 'is-active' : ''} onClick={() => { setMovementMode('entry'); setMovementDialogOpen(true); }}>＋ Registrar entrada</button><button type="button" className={movementMode === 'exit' ? 'is-active' : ''} onClick={() => { setMovementMode('exit'); setMovementDialogOpen(true); }}>− Registrar salida</button></div><Dialog open={movementDialogOpen} onOpenChange={setMovementDialogOpen}><DialogContent className="rocha-admin-dialog"><DialogHeader><DialogTitle>{movementMode === 'entry' ? 'Registrar entrada' : 'Registrar salida'}</DialogTitle><DialogDescription>{movementMode === 'entry' ? 'Añade unidades recibidas a una variante.' : 'Registra unidades retiradas o una corrección de existencias.'}</DialogDescription></DialogHeader><form onSubmit={event => { inventory(event); if (selected && delta && reason.trim()) setMovementDialogOpen(false); }}>{selectVariant}<div className="admin-field-grid"><label>Unidades<input type="number" min="1" step="1" required value={delta} onChange={e => setDelta(e.target.value)} placeholder="Ej. 3" /></label><label>Motivo<input required maxLength={500} value={reason} onChange={e => setReason(e.target.value)} placeholder={movementMode === 'entry' ? 'Ej. Reposición de colección' : 'Ej. Pieza dañada o ajuste'} /></label></div><button disabled={!online || busy || !!pending || catalogBusy}>{movementMode === 'entry' ? 'Guardar entrada' : 'Guardar salida'}</button></form></DialogContent></Dialog></section><InventoryHistory online={online} version={catalogVersion} /></div>
          <div hidden={section !== 'orders'} data-admin-panel="orders"><OrdersPanel online={online} busy={busy || !!pending || catalogBusy} version={catalogVersion} start={start} /></div>
          <div hidden={section !== 'sales'} data-admin-panel="sales"><section className="admin-quick-sale"><div><p className="admin-eyebrow">VENTA EN TIENDA</p><h2>Venta rápida</h2><p>Registra una venta presencial. Al confirmar, se descontarán las unidades del inventario.</p></div><form onSubmit={sale}>{selectVariant}<label>Cantidad<input type="number" min="1" max="999999" required value={quantity} onChange={e => setQuantity(e.target.value)} /></label><button disabled={!online || busy || !!pending || catalogBusy}>Registrar venta</button></form></section><SalesPanel key={session.user.id} actorId={session.user.id} online={online} version={catalogVersion} /></div>
          <div hidden={section !== 'settings'} data-admin-panel="settings"><StoreSettings online={online} /></div>
          <AdminConfirmDialog open={!!confirmation} onOpenChange={open => { if (!open) setConfirmation(null); }} title={confirmation?.title ?? ''} description={confirmation?.description ?? ''} confirmLabel={confirmation?.confirmLabel ?? 'Confirmar'} onConfirm={() => { const action = confirmation?.action; setConfirmation(null); action?.(); }} />
        </>}
        <footer className="admin-footer">Joyería Rocha <span>Hecho para cuidar cada detalle.</span></footer>
      </div>
    </div>
  </main>;
}
