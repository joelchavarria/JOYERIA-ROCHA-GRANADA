import { ROCHA_BRAND } from '../../lib/brand';
import { trustedBrandLogo } from '../../features/branding/domain/branding';

/** Only the built-in logo or an authorized object in this store's Storage is embedded. */
export async function receiptLogoPng(logoUrl: string = ROCHA_BRAND.logoUrl): Promise<string> {
  if (!trustedBrandLogo(logoUrl, import.meta.env.VITE_SUPABASE_URL ?? '')) throw new Error('El logo no pertenece a la tienda.');
  const image = new Image();
  image.crossOrigin = 'anonymous';
  image.referrerPolicy = 'no-referrer';
  image.src = logoUrl;
  await image.decode();
  const canvas = document.createElement('canvas');
  canvas.width = 256; canvas.height = 256;
  const context = canvas.getContext('2d');
  if (!context) throw new Error('No se pudo preparar el logo.');
  context.beginPath(); context.arc(128, 128, 128, 0, Math.PI * 2); context.clip();
  context.fillStyle = '#ffffff'; context.fillRect(0, 0, 256, 256);
  const scale = Math.min(256 / image.naturalWidth, 256 / image.naturalHeight);
  const width = image.naturalWidth * scale, height = image.naturalHeight * scale;
  context.drawImage(image, (256 - width) / 2, (256 - height) / 2, width, height);
  return canvas.toDataURL('image/png');
}
