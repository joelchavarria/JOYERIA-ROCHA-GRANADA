import { adminClient } from '../../../lib/supabase/adminClient';
import type { BrandImageStorage } from './brandImageUpload';
import { brandingVersion } from './brandingValidation';
export { isBrandingConflict } from './brandingValidation';

export type SavedBrandImages = { logo_path: string | null; cover_path: string | null; branding_version: number };
export type BrandImageAttempt = { logoPath: string | null; coverPath: string | null; expectedVersion: number };

function database() {
  if (!adminClient) throw new Error('La conexión con la tienda no está configurada.');
  return adminClient;
}

export async function readBrandImages(): Promise<SavedBrandImages> {
  const { data, error } = await database().from('store_settings').select('logo_path,cover_path,branding_version').maybeSingle();
  if (error) throw error;
  if (!data) throw new Error('Guarda primero el nombre y los datos del negocio.');
  const version = brandingVersion(data.branding_version);
  if (version === null) throw new Error('No se pudo comprobar la versión de las imágenes.');
  return { logo_path: data.logo_path || null, cover_path: data.cover_path || null, branding_version: version };
}

export const brandImageStorage: BrandImageStorage = {
  async upload(path, blob) {
    const { error } = await database().storage.from('store-branding').upload(path, blob, { contentType: blob.type, cacheControl: '31536000', upsert: false });
    if (error) throw error;
  },
  async download(path) {
    const { data, error } = await database().storage.from('store-branding').download(path);
    if (error || !data) throw error || new Error('No se pudo comprobar la imagen.');
    return data;
  },
};

export async function saveBrandImages(attempt: BrandImageAttempt): Promise<number> {
  const { data, error } = await database().rpc('save_store_branding', {
    p_logo_path: attempt.logoPath, p_cover_path: attempt.coverPath, p_expected_version: attempt.expectedVersion,
  });
  if (error) throw error;
  const version = brandingVersion(data);
  if (version === null || version <= attempt.expectedVersion) throw new Error('No se pudo confirmar la versión guardada.');
  return version;
}
