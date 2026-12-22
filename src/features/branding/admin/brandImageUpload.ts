export type BrandImageKind = 'logo' | 'cover';
export type BrandImageDraft = {
  path: string;
  blob: Blob;
  filename: string;
  previewUrl: string;
  uploaded?: boolean;
};
export type BrandImageStorage = {
  upload: (path: string, blob: Blob) => Promise<void>;
  download: (path: string) => Promise<Blob>;
};

async function sameImage(left: Blob, right: Blob): Promise<boolean> {
  if (left.size !== right.size || left.type !== right.type) return false;
  const [leftBytes, rightBytes] = await Promise.all([left.arrayBuffer(), right.arrayBuffer()]);
  const expected = new Uint8Array(leftBytes), actual = new Uint8Array(rightBytes);
  return expected.every((byte, index) => byte === actual[index]);
}

/** Immutable object names and verified bytes make a lost upload response safe to retry. */
export async function uploadBrandImage(draft: BrandImageDraft, storage: BrandImageStorage): Promise<void> {
  if (draft.uploaded) return;
  try { await storage.upload(draft.path, draft.blob); }
  catch {
    let existing: Blob | null = null;
    try { existing = await storage.download(draft.path); } catch { /* Keep the same draft for a later retry. */ }
    if (!existing || !(await sameImage(draft.blob, existing))) {
      throw new Error('No se confirmó la subida. Conservamos la imagen para que puedas reintentar.');
    }
  }
  draft.uploaded = true;
}
