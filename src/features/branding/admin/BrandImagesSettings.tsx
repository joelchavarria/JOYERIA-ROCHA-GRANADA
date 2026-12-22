import { ImagePlus, ImageIcon, LoaderCircle, RotateCcw, Save } from 'lucide-react';
import { Button } from '../../../components/ui/button';
import { brandingImageUrl } from '../domain/branding';
import type { BrandImageKind } from './brandImageUpload';
import { useBrandImageEditor } from './useBrandImageEditor';
import './branding-settings.css';

const fields: { kind: BrandImageKind; title: string; description: string; hint: string }[] = [
  { kind: 'logo', title: 'Logo del negocio', description: 'Se comparte en la cabecera de la tienda, el panel y los comprobantes.', hint: 'Una imagen cuadrada se adapta mejor. Se conserva la imagen completa.' },
  { kind: 'cover', title: 'Portada de la tienda', description: 'La fotografía principal que recibe a tus clientes en la página de inicio.', hint: 'Recomendamos una foto horizontal. Se muestra completa, sin recortarla.' },
];

export function BrandImagesSettings({ online }: { online: boolean }) {
  const editor = useBrandImageEditor(online);
  const locked = editor.loading || editor.saving || !!editor.processing || editor.pending || editor.conflict;
  const hasChanges = Object.keys(editor.drafts).length > 0;
  return <section className="branding-settings" aria-labelledby="branding-images-title">
    <div className="branding-section-heading"><span className="branding-section-icon"><ImageIcon size={22} aria-hidden="true" /></span><div><h2 id="branding-images-title">Logo y portada</h2><p>Una misma identidad para tu tienda, tu panel y tus comprobantes.</p></div></div>
    <p id="branding-upload-help">Elige imágenes JPG, PNG o WebP de hasta 25 MB. Las comprimimos antes de subirlas; cada imagen guardada ocupa como máximo 512 KB.</p>
    {editor.loading && <p role="status">Cargando imágenes…</p>}
    {editor.saved && <div className="branding-image-grid">
      {fields.map(({ kind, title, description, hint }) => {
        const draft = editor.drafts[kind];
        const savedPath = kind === 'logo' ? editor.saved!.logo_path : editor.saved!.cover_path;
        const imageUrl = draft?.previewUrl || brandingImageUrl(savedPath, kind, import.meta.env.VITE_SUPABASE_URL || '');
        return <div className={`branding-image-card branding-image-${kind}`} key={kind}>
          <div className="branding-image-card-heading"><h3>{title}</h3><span className={draft ? 'branding-image-status is-draft' : 'branding-image-status'}>{draft ? 'Vista previa · sin guardar' : 'Imagen actual'}</span></div>
          <div className="branding-preview"><img src={imageUrl} alt={`${draft ? 'Vista previa del nuevo' : 'Imagen actual del'} ${kind === 'logo' ? 'logo' : 'diseño de portada'}`} /></div>
          <p>{description}</p>
          <p className="branding-image-hint" id={`branding-${kind}-hint`}>{hint}</p>
          {draft && <p className="branding-image-file">{draft.filename} <span>· {Math.max(1, Math.ceil(draft.blob.size / 1024))} KB</span></p>}
          <label className="branding-file-label"><span><ImagePlus size={17} aria-hidden="true" /> {kind === 'logo' ? 'Elegir logo' : 'Elegir portada'}</span><input type="file" accept="image/jpeg,image/png,image/webp" disabled={locked} aria-describedby={`branding-upload-help branding-${kind}-hint`} onChange={event => { const file = event.target.files?.[0]; event.target.value = ''; if (file) void editor.choose(kind, file); }} /></label>
          {draft && <Button type="button" variant="outline" className="admin-button-secondary branding-discard" disabled={locked} onClick={() => editor.discard(kind)}><RotateCcw size={15} aria-hidden="true" /> Descartar esta imagen</Button>}
        </div>;
      })}
    </div>}
    {editor.processing && <p className="branding-feedback" role="status"><LoaderCircle className="branding-loading" size={17} aria-hidden="true" /> Preparando y comprimiendo {editor.processing === 'logo' ? 'el logo' : 'la portada'}…</p>}
    {!online && <p className="branding-feedback" role="status">Sin conexión. Puedes preparar las imágenes; vuelve a conectarte para guardarlas. Tu selección se conserva mientras mantengas esta página abierta.</p>}
    {editor.error && <p className="admin-notice" role="alert">{editor.error}</p>}
    {editor.notice && <p className="branding-success" role="status">{editor.notice}</p>}
    <div className="branding-actions">
      {editor.conflict ? <Button type="button" className="admin-button-secondary" disabled={!online || editor.loading} onClick={() => void editor.loadSavedVersion()}>Cargar versión guardada</Button> : editor.saved ? <Button type="button" disabled={!online || editor.saving || editor.loading || !!editor.processing || !hasChanges} onClick={() => void editor.save()}>{editor.saving ? <LoaderCircle size={16} className="branding-loading" aria-hidden="true" /> : <Save size={16} aria-hidden="true" />}{editor.saving ? 'Guardando imágenes…' : editor.pending ? 'Reintentar guardado' : 'Guardar logo y portada'}</Button> : <Button type="button" disabled={!online || editor.loading} onClick={() => void editor.load()}>Volver a cargar imágenes</Button>}
      {hasChanges && !editor.conflict && <p>{editor.pending ? 'Comprobaremos exactamente el mismo guardado.' : 'Los cambios se publican al guardar.'}</p>}
    </div>
  </section>;
}
