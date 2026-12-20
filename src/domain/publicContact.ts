/** Empty/invalid contact disables WhatsApp links rather than selecting a default. */
export function whatsappUrl(value: unknown): string {
  if (typeof value !== 'string' || !/^[+0-9 ().-]+$/.test(value.trim())) return '';
  const digits = value.replace(/\D/g, '');
  return digits.length >= 7 && digits.length <= 15 ? `https://wa.me/${digits}` : '';
}
/** Do not keep stale WhatsApp links from CSV after switching to managed contact. */
export function isWhatsappSocial(platform: string, url: string): boolean {
  if (platform.trim().toLowerCase() === 'whatsapp') return true;
  try { const host = new URL(url).hostname.toLowerCase(); return host === 'wa.me' || host === 'whatsapp.com' || host.endsWith('.whatsapp.com'); } catch { return false; }
}
import type { StoreData } from '../types/content';

/** The public RPC returns one address string, never the private settings row. */
export function publicStoreAddress(value: unknown): string {
  return typeof value === 'string' && value.trim().length <= 500 ? value.trim() : '';
}

export function withoutUnmanagedContact(base: StoreData): StoreData {
  return { ...base, home: { ...base.home, whatsapp: '', location: '' }, socials: base.socials.filter(social => !isWhatsappSocial(social.platform, social.url)) };
}
