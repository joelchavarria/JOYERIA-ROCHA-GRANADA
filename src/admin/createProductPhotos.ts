export type QueuedProductPhoto = {
  id: string;
  file: File;
  encoded?: { blob: Blob; extension: 'webp' | 'jpg' };
  path?: string;
  uploaded?: boolean;
};
type PhotoApi = {
  upload: (path: string, blob: Blob) => Promise<void>;
  download: (path: string) => Promise<Blob>;
  register: (paths: string[]) => Promise<void>;
};

async function sameBytes(left: Blob, right: Blob): Promise<boolean> {
  if (left.size !== right.size || left.type !== right.type) return false;
  const [a, b] = await Promise.all([left.arrayBuffer(), right.arrayBuffer()]);
  const x = new Uint8Array(a), y = new Uint8Array(b);
  return x.every((byte, index) => byte === y[index]);
}

/** Mutates only this in-memory queue so retries reuse compressed bytes and paths. */
export async function uploadNewProductPhotos(productId: string, queue: QueuedProductPhoto[], api: PhotoApi, compress: (file: File) => Promise<{ blob: Blob; extension: 'webp' | 'jpg' }>): Promise<void> {
  if (queue.length < 1 || queue.length > 4) throw new Error('Selecciona de una a cuatro fotos.');
  for (const item of queue) {
    item.encoded ??= await compress(item.file);
    item.path ??= `products/${productId}/${item.id}.${item.encoded.extension}`;
    if (item.uploaded) continue;
    try { await api.upload(item.path, item.encoded.blob); }
    catch {
      // A lost response may mean the immutable object already exists. Verify its
      // bytes before treating the retry as successful; never overwrite it.
      let existing: Blob | null = null;
      try { existing = await api.download(item.path); } catch { /* Not confirmed. */ }
      if (!existing || !(await sameBytes(existing, item.encoded.blob))) throw new Error('No se confirmó la subida de todas las fotos. Conservamos los archivos para reintentar.');
    }
    item.uploaded = true;
  }
  await api.register(queue.map(item => item.path!));
}
