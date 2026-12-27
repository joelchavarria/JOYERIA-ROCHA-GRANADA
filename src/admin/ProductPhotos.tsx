import { useEffect, useReducer, useState } from 'react';
import { initialPhotoState, photoReducer } from './photoState';
import { adminClient } from '../lib/supabase/adminClient';
import { compressPhoto, MAX_INPUT_BYTES } from './compressPhoto';
import { ImagePlus } from 'lucide-react';
import { AdminConfirmDialog } from './AdminConfirmDialog';

type Start = (name: 'set_product_photos' | 'set_product_publication', args: Record<string, unknown>, description: string) => void;
type PhotoRow = { storage_path: string; position: number };
function PhotoPreview({ path }: { path: string }) {
  const [src, setSrc] = useState('');
  useEffect(() => {
    let revoked = false; let objectUrl = '';
    if (!adminClient) return;
    void adminClient.storage.from('product-photos').download(path).then(({ data, error }) => {
      if (!error && data && !revoked) { objectUrl = URL.createObjectURL(data); setSrc(objectUrl); }
    }).catch(() => {});
    return () => { revoked = true; if (objectUrl) URL.revokeObjectURL(objectUrl); };
  }, [path]);
  return src ? <img src={src} alt="Fotografía del producto" /> : <span>Vista previa no disponible</span>;
}
export function ProductPhotos({ productId, productName, status, hasActiveVariant, online, busy, version, start }: { productId: string; productName: string; status: string; hasActiveVariant: boolean; online: boolean; busy: boolean; version: number; start: Start }) {
  const [{ saved, paths, remoteConflict }, dispatch] = useReducer(photoReducer, initialPhotoState);
  const [loading, setLoading] = useState(true); const [error, setError] = useState('');
  const [uploading, setUploading] = useState(false);
  const [confirmation, setConfirmation] = useState<{ kind: 'remote' | 'publication'; publish?: boolean } | null>(null);
  useEffect(() => {
    let cancelled = false;
    if (!adminClient || !online) { setLoading(false); return; }
    setLoading(true); setError('');
    void adminClient.from('product_photos').select('storage_path,position').eq('product_id', productId).order('position').then(({ data, error: readError }) => {
      if (cancelled) return;
      if (readError) { setError('No se pudieron cargar las fotos. Comprueba tus permisos y conexión.'); setLoading(false); return; }
      const current = ((data ?? []) as PhotoRow[]).map(item => item.storage_path);
      dispatch({ type: 'remote', paths: current });
      setLoading(false);
    }, () => { if (!cancelled) { setError('No se pudieron cargar las fotos.'); setLoading(false); } });
    return () => { cancelled = true; };
  }, [productId, online, version]);
  const changed = JSON.stringify(saved) !== JSON.stringify(paths);
  function move(index: number, offset: number) { dispatch({ type: 'move', index, offset }); }
  async function acceptRemote() {
    if (!adminClient || !online || busy || uploading || loading || !remoteConflict) return;
    setLoading(true); setError('');
    try {
      const { data, error: readError } = await adminClient.from('product_photos').select('storage_path,position').eq('product_id', productId).order('position');
      if (readError) { setError('No se pudo comprobar la versión actual. Tus cambios no se descartaron.'); return; }
      dispatch({ type: 'acceptRemote', paths: ((data ?? []) as PhotoRow[]).map(item => item.storage_path) });
    } catch { setError('No se pudo comprobar la versión actual. Tus cambios no se descartaron.'); }
    finally { setLoading(false); }
  }
  async function upload(files: FileList | null) {
    if (!adminClient || !files || !online || busy || uploading || remoteConflict) return;
    const selected = Array.from(files);
    if (selected.length + paths.length > 4) { setError('Puedes agregar hasta cuatro fotos por producto.'); return; }
    if (selected.some(file => !['image/jpeg', 'image/png', 'image/webp'].includes(file.type) || file.size === 0 || file.size > MAX_INPUT_BYTES)) { setError('Selecciona imágenes JPEG, PNG o WebP de hasta 25 MB cada una.'); return; }
    setUploading(true); setError('');
    try {
      for (const file of selected) {
        const { blob, extension } = await compressPhoto(file);
        const path = `products/${productId}/${crypto.randomUUID()}.${extension}`;
        const { error: uploadError } = await adminClient.storage.from('product-photos').upload(path, blob, { contentType: blob.type, upsert: false });
        if (uploadError) { setError('No se pudieron subir todas las fotos. Comprueba tu conexión y permisos; guarda las que sí se cargaron.'); break; }
        dispatch({ type: 'append', path });
      }
    } catch (cause) { setError(`${cause instanceof Error ? cause.message : 'No se pudo comprimir o subir la foto.'} Guarda las fotos que sí se cargaron.`); }
    finally { setUploading(false); }
  }
  return <div className="admin-photos"><div className="admin-product-steps" aria-label="Proceso del producto"><span>1 · Datos</span><span className="is-active">2 · Fotos</span><span>3 · Publicar</span></div><div className="admin-photo-title-row"><div><p className="admin-eyebrow">PASO 2 DE 3</p><h3>Fotos del producto</h3></div><span className="admin-status-pill">{status === 'published' ? 'Publicado' : 'Borrador'}</span></div><p>Una foto principal hace que tu pieza destaque. Puedes añadir hasta cuatro; se comprimen automáticamente y la primera será la portada.</p>
    {error && <p className="admin-notice" role="status">{error}</p>}{remoteConflict && <><p role="status">Las fotos cambiaron en otra sesión. Tus cambios locales siguen sin guardar.</p><button type="button" disabled={!online || busy || uploading || loading} onClick={() => setConfirmation({ kind: 'remote' })}>Cargar versión actual</button></>}{loading ? <p>Cargando fotos…</p> : <>
      <label className="admin-remote-photo-picker"><ImagePlus size={24} aria-hidden="true" /><strong>{paths.length >= 4 ? 'Máximo de 4 fotos alcanzado' : 'Añadir fotos del producto'}</strong><small>JPEG, PNG o WebP · hasta 4 fotos · la primera será la portada</small><input type="file" accept="image/jpeg,image/png,image/webp" multiple disabled={busy || uploading || !online || !!remoteConflict || paths.length >= 4} onChange={event => { void upload(event.target.files); event.target.value = ''; }} /></label>{uploading && <p>Comprimiendo y subiendo fotos…</p>}
      {paths.length === 0 && <p>No hay fotos registradas para este producto.</p>}
      <ol>{paths.map((path, index) => <li key={path}><PhotoPreview path={path} /><span>Foto {index + 1}{index === 0 ? ' · principal' : ''}</span><button type="button" disabled={busy || uploading || !online || index === 0} onClick={() => move(index, -1)}>Subir posición</button><button type="button" disabled={busy || uploading || !online || index === paths.length - 1} onClick={() => move(index, 1)}>Bajar posición</button><button type="button" disabled={busy || uploading || !online} onClick={() => dispatch({ type: 'remove', path })}>Quitar de la lista</button></li>)}</ol>
      {changed && <><p>Las fotos y su orden se aplicarán al guardar. Los archivos retirados no se borran físicamente.</p><button type="button" disabled={!online || busy || uploading || !!remoteConflict || (status === 'published' && paths.length === 0)} onClick={() => start('set_product_photos', { p_product_id: productId, p_expected_paths: saved, p_storage_paths: paths }, `Actualizar fotos: ${productName}`)}>Guardar fotos</button><button type="button" disabled={busy || uploading || !!remoteConflict} onClick={() => dispatch({ type: 'discard' })}>Descartar cambios</button>{status === 'published' && paths.length === 0 && <p>Un producto publicado debe conservar al menos una foto.</p>}</>}
      <p>Estado: {status === 'published' ? 'Publicado' : status === 'draft' ? 'Borrador' : 'Archivado'}.</p>
      {status !== 'archived' && <button type="button" disabled={!online || busy || uploading || changed || (status !== 'published' && saved.length === 0)} onClick={() => setConfirmation({ kind: 'publication', publish: status !== 'published' })}>{status === 'published' ? 'Ocultar producto' : 'Publicar producto'}</button>}
      {status !== 'archived' && !hasActiveVariant && <p>Sin una variante activa, la pieza se muestra con precio y disponibilidad por consultar. Agrega una variante con su precio e inventario para habilitar pedidos.</p>}
      {changed && <p>Guarda o descarta los cambios de fotos antes de cambiar la publicación.</p>}
    </>}
    <AdminConfirmDialog
      open={confirmation?.kind === 'remote'}
      onOpenChange={(open: boolean) => { if (!open) setConfirmation(null); }}
      title="Cargar fotos guardadas"
      description="Se descartarán los cambios de fotos sin guardar y se cargará la versión actual del servidor."
      confirmLabel="Cargar versión actual"
      onConfirm={() => void acceptRemote()}
      destructive
    />
    <AdminConfirmDialog
      open={confirmation?.kind === 'publication'}
      onOpenChange={(open: boolean) => { if (!open) setConfirmation(null); }}
      title={confirmation?.publish ? 'Publicar producto' : 'Ocultar producto'}
      description={confirmation?.publish ? 'El producto quedará visible en el catálogo para tus clientes.' : 'El producto dejará de mostrarse en el catálogo, pero conservará sus datos.'}
      confirmLabel={confirmation?.publish ? 'Publicar producto' : 'Ocultar producto'}
      onConfirm={() => { const publish = confirmation?.publish ?? false; start('set_product_publication', { p_product_id: productId, p_expected_status: status, p_publish: publish }, `${publish ? 'Publicar' : 'Ocultar'} producto: ${productName}`); }}
    />
  </div>;
}
