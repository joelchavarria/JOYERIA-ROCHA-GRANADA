import { brandingEndpoint, DEFAULT_BRANDING, parseBranding } from '../domain/branding';

export async function loadPublicBranding(signal: AbortSignal) {
  const endpoint = brandingEndpoint(import.meta.env.VITE_SUPABASE_URL?.trim() ?? '');
  const key = import.meta.env.VITE_SUPABASE_ANON_KEY?.trim();
  if (!endpoint || !key || key.startsWith('sb_secret_')) return DEFAULT_BRANDING;
  const response = await fetch(`${endpoint}/rest/v1/rpc/public_store_branding`, {
    method: 'POST', headers: { apikey: key, Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' },
    body: '{}', signal, cache: 'no-store', credentials: 'omit',
  });
  if (!response.ok) throw new Error('No se pudo cargar la imagen del negocio.');
  return parseBranding(await response.json(), endpoint);
}
