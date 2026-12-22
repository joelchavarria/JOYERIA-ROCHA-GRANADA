import { useCallback, useEffect, useRef, useState } from 'react';
import { compressPhoto } from '../../../admin/compressPhoto';
import { type BrandImageDraft, type BrandImageKind, uploadBrandImage } from './brandImageUpload';
import { brandImageStorage, isBrandingConflict, readBrandImages, saveBrandImages, type BrandImageAttempt, type SavedBrandImages } from './brandingRepository';

export function useBrandImageEditor(online: boolean) {
  const [saved, setSaved] = useState<SavedBrandImages | null>(null);
  const [drafts, setDrafts] = useState<Partial<Record<BrandImageKind, BrandImageDraft>>>({});
  const [loading, setLoading] = useState(false);
  const [processing, setProcessing] = useState<BrandImageKind | null>(null);
  const [saving, setSaving] = useState(false);
  const [pending, setPending] = useState<BrandImageAttempt | null>(null);
  const [conflict, setConflict] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const busy = useRef(false);
  const active = useRef(true);
  const loaded = useRef(false);
  const urls = useRef(new Set<string>());

  useEffect(() => {
    active.current = true;
    return () => { active.current = false; urls.current.forEach(url => URL.revokeObjectURL(url)); urls.current.clear(); };
  }, []);

  const load = useCallback(async () => {
    if (!online || busy.current) return;
    busy.current = true; setLoading(true); setError('');
    try {
      const current = await readBrandImages();
      if (active.current) { setSaved(current); loaded.current = true; }
    } catch (cause) {
      if (active.current) setError(cause instanceof Error ? cause.message : 'No se pudieron cargar las imágenes. Comprueba la conexión y vuelve a intentar.');
    } finally { busy.current = false; if (active.current) setLoading(false); }
  }, [online]);

  useEffect(() => { if (!loaded.current) void load(); }, [load]);
  useEffect(() => {
    const onBusinessSaved = () => { if (!loaded.current) void load(); };
    window.addEventListener('rocha:branding-updated', onBusinessSaved);
    return () => window.removeEventListener('rocha:branding-updated', onBusinessSaved);
  }, [load]);

  async function choose(kind: BrandImageKind, file: File) {
    if (busy.current || pending || conflict) return;
    busy.current = true; setProcessing(kind); setError(''); setNotice('');
    try {
      const encoded = await compressPhoto(file);
      if (!active.current) return;
      const previewUrl = URL.createObjectURL(encoded.blob);
      urls.current.add(previewUrl);
      const previous = drafts[kind];
      if (previous) { URL.revokeObjectURL(previous.previewUrl); urls.current.delete(previous.previewUrl); }
      setDrafts(current => ({ ...current, [kind]: { path: `${kind}/${crypto.randomUUID()}.${encoded.extension}`, blob: encoded.blob, filename: file.name, previewUrl } }));
    } catch (cause) { if (active.current) setError(cause instanceof Error ? cause.message : 'No se pudo preparar la imagen.'); }
    finally { busy.current = false; if (active.current) setProcessing(null); }
  }

  function discard(kind: BrandImageKind) {
    if (busy.current || pending || conflict) return;
    const previous = drafts[kind];
    if (previous) { URL.revokeObjectURL(previous.previewUrl); urls.current.delete(previous.previewUrl); }
    setDrafts(current => { const next = { ...current }; delete next[kind]; return next; });
    setError(''); setNotice('');
  }

  function complete(attempt: BrandImageAttempt, version: number) {
    setSaved({ logo_path: attempt.logoPath, cover_path: attempt.coverPath, branding_version: version });
    setDrafts({}); setPending(null); setConflict(false); setNotice('Logo y portada guardados. La nueva imagen de tu negocio ya está aplicada.');
    urls.current.forEach(url => URL.revokeObjectURL(url)); urls.current.clear();
    window.dispatchEvent(new Event('rocha:branding-updated'));
  }

  async function save() {
    if (!online || busy.current || !saved || conflict || (!pending && !Object.keys(drafts).length)) return;
    busy.current = true; setSaving(true); setError(''); setNotice('');
    const attempt = pending ?? { logoPath: drafts.logo?.path ?? saved.logo_path, coverPath: drafts.cover?.path ?? saved.cover_path, expectedVersion: saved.branding_version };
    let registrationStarted = !!pending;
    try {
      for (const draft of Object.values(drafts)) await uploadBrandImage(draft, brandImageStorage);
      registrationStarted = true;
      if (active.current) setPending(attempt);
      const version = await saveBrandImages(attempt);
      if (active.current) complete(attempt, version);
    } catch (cause) {
      if (!active.current) return;
      if (isBrandingConflict(cause)) {
        setConflict(true);
        setError('Las imágenes cambiaron en otra sesión. Tu selección sigue aquí, pero no se sobrescribirá la versión guardada.');
      } else if (registrationStarted) {
        setError('No se confirmó el guardado. Conservamos las mismas imágenes y versión: pulsa Reintentar guardado para comprobarlo sin duplicarlas.');
      } else {
        setError(cause instanceof Error ? cause.message : 'No se pudieron subir las imágenes. Tu selección se conserva para reintentar.');
      }
    } finally { busy.current = false; if (active.current) setSaving(false); }
  }

  async function loadSavedVersion() {
    if (!online || busy.current || !conflict) return;
    if (!window.confirm('Se descartará tu selección sin guardar y se mostrarán las imágenes guardadas en la tienda. ¿Continuar?')) return;
    busy.current = true; setLoading(true); setError('');
    try {
      const current = await readBrandImages();
      if (!active.current) return;
      setSaved(current); setDrafts({}); setPending(null); setConflict(false);
      urls.current.forEach(url => URL.revokeObjectURL(url)); urls.current.clear();
      setNotice('Se cargaron las imágenes guardadas. Ya puedes elegir otras.');
    } catch { if (active.current) setError('No se pudo cargar la versión guardada. Tu selección no se descartó.'); }
    finally { busy.current = false; if (active.current) setLoading(false); }
  }

  return { saved, drafts, loading, processing, saving, pending: !!pending, conflict, error, notice, load, choose, discard, save, loadSavedVersion };
}
