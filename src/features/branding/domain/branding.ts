export const DEFAULT_BRANDING = {
  name: 'Joyería Rocha',
  logoUrl: '/brand/joyeria-rocha-logo.webp',
  coverUrl: '/brand/joyeria-rocha-portada.webp',
} as const;
export type StoreBranding = { name: string; logoUrl: string; coverUrl: string };
export type BrandImageKind = 'logo' | 'cover';
const imagePath = /^(logo|cover)\/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.(webp|jpg)$/;
export function validBrandingPath(path: unknown, kind: BrandImageKind): path is string {
  return typeof path === 'string' && imagePath.test(path) && path.startsWith(`${kind}/`);
}
export function brandingEndpoint(value: string): string | null {
  try {
    const url = new URL(value);
    if ((url.protocol !== 'https:' && !(url.protocol === 'http:' && ['localhost', '127.0.0.1', '[::1]'].includes(url.hostname))) || url.username || url.password || url.search || url.hash || !['', '/'].includes(url.pathname)) return null;
    return url.origin;
  } catch { return null; }
}
export function brandingImageUrl(path: string | null | undefined, kind: BrandImageKind, supabaseUrl: string): string {
  const endpoint = brandingEndpoint(supabaseUrl);
  return endpoint && validBrandingPath(path, kind) ? `${endpoint}/storage/v1/object/public/store-branding/${path}` : DEFAULT_BRANDING[kind === 'logo' ? 'logoUrl' : 'coverUrl'];
}
export function parseBranding(raw: unknown, endpoint: string): StoreBranding {
  const row = raw && typeof raw === 'object' && !Array.isArray(raw) ? raw as Record<string, unknown> : {};
  return {
    name: typeof row.business_name === 'string' && row.business_name.trim().length > 0 && row.business_name.trim().length <= 200 ? row.business_name.trim() : DEFAULT_BRANDING.name,
    logoUrl: brandingImageUrl(typeof row.logo_path === 'string' ? row.logo_path : null, 'logo', endpoint),
    coverUrl: brandingImageUrl(typeof row.cover_path === 'string' ? row.cover_path : null, 'cover', endpoint),
  };
}
/** Exporters only fetch the built-in logo or an exact configured Storage object. */
export function trustedBrandLogo(url: string, supabaseUrl: string): boolean {
  if (url === DEFAULT_BRANDING.logoUrl) return true;
  const endpoint = brandingEndpoint(supabaseUrl);
  const prefix = endpoint && `${endpoint}/storage/v1/object/public/store-branding/`;
  return !!prefix && url.startsWith(prefix) && validBrandingPath(url.slice(prefix.length), 'logo');
}
