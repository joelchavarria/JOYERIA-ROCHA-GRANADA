import { ROCHA_BRAND } from '../../lib/brand';

/** Only the official same-origin asset is embedded; no customer or external URL is fetched. */
export async function receiptLogoPng(): Promise<string> {
  const image = new Image();
  image.src = ROCHA_BRAND.logoUrl;
  await image.decode();
  const canvas = document.createElement('canvas');
  canvas.width = 256; canvas.height = 256;
  const context = canvas.getContext('2d');
  if (!context) throw new Error('No se pudo preparar el logo.');
  context.beginPath(); context.arc(128, 128, 128, 0, Math.PI * 2); context.clip();
  context.drawImage(image, 0, 0, 256, 256);
  return canvas.toDataURL('image/png');
}
