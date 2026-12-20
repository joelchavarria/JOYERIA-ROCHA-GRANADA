import { useCallback, useEffect, useState } from 'react';
import { adminClient } from '../lib/supabase/adminClient';

type Movement = { id: string; created_at: string; quantity_delta: number; reason: string; sale_id: string | null; product_variants: { color: string | null; size: string | null; products: { name: string } | null } | null };

export function InventoryHistory({ online, version }: { online: boolean; version: number }) {
  const [movements, setMovements] = useState<Movement[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const refresh = useCallback(async () => {
    if (!adminClient || !online) return;
    setLoading(true); setError('');
    const { data, error: readError } = await adminClient.from('inventory_movements').select('id,created_at,quantity_delta,reason,sale_id,product_variants(color,size,products(name))').order('created_at', { ascending: false }).limit(100);
    if (readError) { setMovements([]); setError('No se pudo consultar el historial. Verifica la conexión y los permisos.'); }
    else setMovements((data ?? []) as unknown as Movement[]);
    setLoading(false);
  }, [online]);
  useEffect(() => { void refresh(); }, [refresh, version]);
  return <section><h2>Historial de inventario</h2><p>Últimos 100 movimientos, incluidos ajustes y descuentos por ventas.</p><button type="button" disabled={!online || loading} onClick={() => void refresh()}>Actualizar historial</button>
    {error && <p className="admin-notice" role="status">{error}</p>}
    {loading && <p>Cargando…</p>}
    {!loading && !error && movements.length === 0 && <p>No hay movimientos registrados.</p>}
    {!loading && movements.map(movement => <article className="admin-order" key={movement.id}><h3>{[movement.product_variants?.products?.name ?? 'Producto', movement.product_variants?.color, movement.product_variants?.size].filter(Boolean).join(' · ')}</h3><p>{new Date(movement.created_at).toLocaleString('es-NI')} · {movement.quantity_delta > 0 ? '+' : ''}{movement.quantity_delta} unidad(es)</p><p>{movement.reason}{movement.sale_id ? ' · Venta registrada' : ''}</p></article>)}
  </section>;
}
