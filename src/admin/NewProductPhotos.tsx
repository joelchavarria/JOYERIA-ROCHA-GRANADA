import { useEffect, useState } from 'react';
import { ImagePlus, X, ArrowLeft, ArrowRight } from 'lucide-react';
import { MAX_INPUT_BYTES } from './compressPhoto';
import type { QueuedProductPhoto } from './createProductPhotos';

function LocalPreview({ file }: { file: File }) {
  const [url, setUrl] = useState('');
  useEffect(() => { const next = URL.createObjectURL(file); setUrl(next); return () => URL.revokeObjectURL(next); }, [file]);
  return url ? <img src={url} alt={file.name} /> : null;
}
export function NewProductPhotos({ photos, disabled, onChange }: { photos: QueuedProductPhoto[]; disabled: boolean; onChange: (photos: QueuedProductPhoto[]) => void }) {
  const [error, setError] = useState('');
  function select(files: FileList | null) {
    if (!files || disabled) return;
    const selected = Array.from(files);
    if (photos.length + selected.length > 4) { setError('El máximo es de cuatro fotos. Quita una antes de agregar otra.'); return; }
    if (selected.some(file => !['image/jpeg', 'image/png', 'image/webp'].includes(file.type) || file.size === 0 || file.size > MAX_INPUT_BYTES)) { setError('Elige fotos JPEG, PNG o WebP de hasta 25 MB. Si tienes HEIC, expórtala primero como JPEG.'); return; }
    setError(''); onChange([...photos, ...selected.map(file => ({ id: crypto.randomUUID(), file }))]);
  }
  function move(index: number, offset: number) { const next = [...photos]; [next[index], next[index + offset]] = [next[index + offset], next[index]]; onChange(next); }
  return <div className="admin-new-photos"><div className="admin-photo-heading"><div><h3>Fotos del producto</h3><p className="admin-photo-subtitle">La primera será la portada de tu pieza.</p></div><span>{photos.length}/4</span></div><label className="admin-photo-picker"><ImagePlus size={27} aria-hidden="true" /><strong>{photos.length >= 4 ? 'Máximo de fotos alcanzado' : 'Añadir fotos del producto'}</strong><small>JPEG, PNG o WebP · hasta 4 fotos · se comprimen automáticamente</small><input type="file" accept="image/jpeg,image/png,image/webp" multiple disabled={disabled || photos.length >= 4} onChange={event => { select(event.target.files); event.target.value = ''; }} /></label>{error && <p role="alert">{error}</p>}<ol className="admin-selected-photos">{photos.map((photo, index) => <li key={photo.id}><LocalPreview file={photo.file} /><span>{index === 0 ? 'Portada principal' : `Foto ${index + 1}`}</span><div><button type="button" aria-label={`Mover foto ${index + 1} antes`} disabled={disabled || index === 0} onClick={() => move(index, -1)}><ArrowLeft size={14} /></button><button type="button" aria-label={`Mover foto ${index + 1} después`} disabled={disabled || index === photos.length - 1} onClick={() => move(index, 1)}><ArrowRight size={14} /></button><button type="button" aria-label={`Quitar foto ${index + 1}`} disabled={disabled} onClick={() => onChange(photos.filter(item => item.id !== photo.id))}><X size={14} /></button></div></li>)}</ol></div>;
}
