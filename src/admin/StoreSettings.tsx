import { useEffect, useRef, useState, type FormEvent } from 'react';
import { adminClient } from '../lib/supabase/adminClient';
import { whatsappUrl } from '../domain/publicContact';
import { BrandImagesSettings } from '../features/branding/admin/BrandImagesSettings';

type Settings = { business_name: string; address: string | null; whatsapp: string | null; payment_details: string | null };
const empty: Settings = { business_name: '', address: '', whatsapp: '', payment_details: '' };

export function StoreSettings({ online }: { online: boolean }) {
  const [values, setValues] = useState<Settings>(empty);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState('');
  const [loaded, setLoaded] = useState(false);
  const loadedOnce = useRef(false);
  const [reload, setReload] = useState(0);
  useEffect(() => {
    if (loadedOnce.current) return;
    if (!adminClient || !online) { setLoading(false); return; }
    setLoading(true);
    let active = true;
    void adminClient.from('store_settings').select('business_name,address,whatsapp,payment_details').maybeSingle().then(({ data, error }) => {
      if (!active) return;
      if (error) { setMessage('No se pudo cargar la configuración. Verifica la conexión y los permisos.'); setLoaded(false); }
      else { setValues(data ?? empty); setLoaded(true); loadedOnce.current = true; }
      setLoading(false);
    }, () => { if (active) { setMessage('No se pudo cargar la configuración. Comprueba tu conexión y vuelve a intentar.'); setLoading(false); } });
    return () => { active = false; };
  }, [online, reload]);
  async function save(event: FormEvent) {
    event.preventDefault();
    if (!adminClient || !online || saving || !loaded) return;
    if (values.whatsapp?.trim() && !whatsappUrl(values.whatsapp)) { setMessage('Introduce un número de WhatsApp válido con código de país, por ejemplo +505 8888 9999.'); return; }
    setSaving(true); setMessage('');
    try {
      const { error } = await adminClient.rpc('save_store_settings', { p_business_name: values.business_name.trim(), p_address: values.address, p_whatsapp: values.whatsapp, p_payment_details: values.payment_details });
      setMessage(error ? 'No se confirmó el cambio. Revisa los datos, permisos y conexión antes de reintentar.' : 'Datos del negocio guardados.');
      if (!error) window.dispatchEvent(new Event('rocha:branding-updated'));
    } catch { setMessage('No se confirmó el cambio. Revisa la conexión antes de reintentar.'); }
    finally { setSaving(false); }
  }
  return <><section><h2>Datos del negocio</h2><p>El nombre identifica tu negocio en la tienda, el panel y los comprobantes. La dirección también aparece en el pie de página de la tienda. Los datos de pago quedan visibles solo en el panel para compartirlos con el cliente cuando corresponda.</p>
    {loading ? <p>Cargando…</p> : <form onSubmit={save}>
      <label>Nombre del negocio<input required maxLength={200} value={values.business_name} onChange={e => setValues({ ...values, business_name: e.target.value })} /></label>
      <label>Dirección<input maxLength={500} value={values.address ?? ''} onChange={e => setValues({ ...values, address: e.target.value })} /></label>
      <label>WhatsApp con código de país<input maxLength={40} value={values.whatsapp ?? ''} onChange={e => setValues({ ...values, whatsapp: e.target.value })} placeholder="+505 8888 9999" /></label>
      <label>Información para transferencias<textarea maxLength={2000} value={values.payment_details ?? ''} onChange={e => setValues({ ...values, payment_details: e.target.value })} /></label>
      <button disabled={!online || saving || !loaded}>Guardar datos</button>
    </form>}
    {!loading && !loaded && <button type="button" disabled={!online} onClick={() => setReload(value => value + 1)}>Volver a cargar los datos</button>}
    {message && <p className="admin-notice" role="status">{message}</p>}
  </section><BrandImagesSettings online={online} /></>;
}
