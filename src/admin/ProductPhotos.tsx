import { useEffect, useState } from 'react';
import { adminClient } from './client';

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
  const [saved, setSaved] = useState<string[]>([]); const [paths, setPaths] = useState<string[]>([]); const [loading, setLoading] = useState(true); const [error, setError] = useState('');
  const [uploading, setUploading] = useState(false);
  const [remoteConflict, setRemoteConflict] = useState<string[] | null>(null);
  useEffect(() => {
    let cancelled = false;
    if (!adminClient || !online) { setLoading(false); return; }
    setLoading(true); setError('');
    void adminClient.from('product_photos').select('storage_path,position').eq('product_id', productId).order('position').then(({ data, error: readError }) => {
      if (cancelled) return;
      if (readError) { setError('No se pudieron cargar las fotos. Comprueba tus permisos y conexión.'); setLoading(false); return; }
      const current = ((data ?? []) as PhotoRow[]).map(item => item.storage_path);
      const equals = (a: string[], b: string[]) => JSON.stringify(a) === JSON.stringify(b);
      if (equals(paths, saved) || equals(paths, current)) { setSaved(current); setPaths(current); setRemoteConflict(null); }
      else if (!equals(saved, current)) { setRemoteConflict(current); setError('Las fotos cambiaron en otra sesión. Recarga la versión actual antes de guardar.'); }
      setLoading(false);
    }, () => { if (!cancelled) { setError('No se pudieron cargar las fotos.'); setLoading(false); } });
    return () => { cancelled = true; };
  }, [productId, online, version]);
  const changed = JSON.stringify(saved) !== JSON.stringify(paths);
  function move(index: number, offset: number) {
    setPaths(current => { const target = index + offset; if (target < 0 || target >= current.length) return current; const next = [...current]; [next[index], next[target]] = [next[target], next[index]]; return next; });
  }
  async function upload(files: FileList | null) {
    if (!adminClient || !files || !online || busy || uploading || remoteConflict) return;
    const selected = Array.from(files);
    if (selected.length + paths.length > 4) { setError('Puedes agregar hasta cuatro fotos por producto.'); return; }
    const extensions: Record<string, string> = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp' };
    if (selected.some(file => !extensions[file.type] || file.size === 0 || file.size > 8388608)) { setError('Selecciona imágenes JPEG, PNG o WebP de hasta 8 MB cada una.'); return; }
    setUploading(true); setError('');
    try {
      for (const file of selected) {
        const path = `products/${productId}/${crypto.randomUUID()}.${extensions[file.type]}`;
        const { error: uploadError } = await adminClient.storage.from('product-photos').upload(path, file, { contentType: file.type, upsert: false });
        if (uploadError) { setError('No se pudieron subir todas las fotos. Comprueba tu conexión y permisos; guarda las que sí se cargaron.'); break; }
        setPaths(current => [...current, path]);
      }
    } catch { setError('No se pudieron subir todas las fotos. Comprueba tu conexión; guarda las que sí se cargaron.'); }
    finally { setUploading(false); }
  }
  return <div className="admin-photos"><h3>Fotos y publicación</h3><p>Hasta cuatro fotografías por producto; debe tener al menos una para publicarse. Formatos JPEG, PNG o WebP, máximo 8 MB por foto.</p>
    {error && <p className="admin-notice" role="status">{error}</p>}{remoteConflict && <button type="button" onClick={() => { setPaths(remoteConflict); setSaved(remoteConflict); setRemoteConflict(null); setError(''); }}>Cargar versión actual</button>}{loading ? <p>Cargando fotos…</p> : <>
      <label>Agregar fotos<input type="file" accept="image/jpeg,image/png,image/webp" multiple disabled={busy || uploading || !online || !!remoteConflict || paths.length >= 4} onChange={event => { void upload(event.target.files); event.target.value = ''; }} /></label>{uploading && <p>Subiendo fotos…</p>}
      {paths.length === 0 && <p>No hay fotos registradas para este producto.</p>}
      <ol>{paths.map((path, index) => <li key={path}><PhotoPreview path={path} /><span>Foto {index + 1}{index === 0 ? ' · principal' : ''}</span><button type="button" disabled={busy || uploading || !online || index === 0} onClick={() => move(index, -1)}>Subir posición</button><button type="button" disabled={busy || uploading || !online || index === paths.length - 1} onClick={() => move(index, 1)}>Bajar posición</button><button type="button" disabled={busy || uploading || !online} onClick={() => setPaths(items => items.filter(item => item !== path))}>Quitar de la lista</button></li>)}</ol>
      {changed && <><p>Las fotos y su orden se aplicarán al guardar. Los archivos retirados no se borran físicamente.</p><button type="button" disabled={!online || busy || uploading || !!remoteConflict || (status === 'published' && paths.length === 0)} onClick={() => start('set_product_photos', { p_product_id: productId, p_expected_paths: saved, p_storage_paths: paths }, `Actualizar fotos: ${productName}`)}>Guardar fotos</button><button type="button" disabled={busy || uploading || !!remoteConflict} onClick={() => setPaths(saved)}>Descartar cambios</button>{status === 'published' && paths.length === 0 && <p>Un producto publicado debe conservar al menos una foto.</p>}</>}
      <p>Estado: {status === 'published' ? 'Publicado' : status === 'draft' ? 'Borrador' : 'Archivado'}.</p>
      {status !== 'archived' && <button type="button" disabled={!online || busy || uploading || changed || (status !== 'published' && (saved.length === 0 || !hasActiveVariant))} onClick={() => { const publish = status !== 'published'; if (window.confirm(publish ? '¿Publicar este producto en el catálogo?' : '¿Ocultar este producto del catálogo?')) start('set_product_publication', { p_product_id: productId, p_expected_status: status, p_publish: publish }, `${publish ? 'Publicar' : 'Ocultar'} producto: ${productName}`); }}>{status === 'published' ? 'Ocultar producto' : 'Publicar producto'}</button>}
      {status === 'draft' && !hasActiveVariant && <p>Agrega una variante activa para que el producto pueda mostrarse en el catálogo.</p>}
      {changed && <p>Guarda o descarta los cambios de fotos antes de cambiar la publicación.</p>}
    </>}
  </div>;
}
