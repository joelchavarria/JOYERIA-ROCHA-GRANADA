export const MAX_INPUT_BYTES = 25 * 1024 * 1024;
export const MAX_UPLOAD_BYTES = 512 * 1024;
const TARGET_BYTES = 300 * 1024;
const MAX_DIMENSION = 1600;
const MIN_DIMENSION = 640;
const mimeTypes = new Set(['image/jpeg', 'image/png', 'image/webp']);

function encode(canvas: HTMLCanvasElement, type: string, quality: number): Promise<Blob | null> {
  return new Promise(resolve => canvas.toBlob(resolve, type, quality));
}

/** Decodes and re-encodes the image locally; no uncompressed image is uploaded. */
export async function compressPhoto(file: File): Promise<{ blob: Blob; extension: 'webp' | 'jpg' }> {
  if (!mimeTypes.has(file.type) || !file.size || file.size > MAX_INPUT_BYTES) {
    throw new Error('Selecciona imágenes JPEG, PNG o WebP de hasta 25 MB cada una.');
  }
  const url = URL.createObjectURL(file);
  try {
    const image = new Image();
    await new Promise<void>((resolve, reject) => {
      image.onload = () => resolve();
      image.onerror = () => reject(new Error('No se pudo leer una imagen. Comprueba que no esté dañada.'));
      image.src = url;
    });
    const width = image.naturalWidth, height = image.naturalHeight;
    if (!width || !height || width * height > 80_000_000) throw new Error('La imagen tiene dimensiones demasiado grandes.');
    let scale = Math.min(1, MAX_DIMENSION / Math.max(width, height));
    const canvas = document.createElement('canvas');
    const context = canvas.getContext('2d');
    if (!context) throw new Error('Este navegador no puede comprimir imágenes.');
    let best: Blob | null = null;
    for (let step = 0; step < 5; step++) {
      canvas.width = Math.max(1, Math.round(width * scale));
      canvas.height = Math.max(1, Math.round(height * scale));
      context.clearRect(0, 0, canvas.width, canvas.height);
      context.drawImage(image, 0, 0, canvas.width, canvas.height);
      for (const quality of [0.78, 0.68, 0.58, 0.48]) {
        let blob = await encode(canvas, 'image/webp', quality);
        // Some browsers silently fall back to PNG when WebP is unsupported.
        if (!blob || blob.type !== 'image/webp') {
          context.globalCompositeOperation = 'destination-over';
          context.fillStyle = '#fff';
          context.fillRect(0, 0, canvas.width, canvas.height);
          context.globalCompositeOperation = 'source-over';
          blob = await encode(canvas, 'image/jpeg', quality);
        }
        if (!blob || !['image/webp', 'image/jpeg'].includes(blob.type) || !blob.size) throw new Error('Este navegador no pudo comprimir la imagen.');
        if (!best || blob.size < best.size) best = blob;
        if (blob.size <= TARGET_BYTES) return { blob, extension: blob.type === 'image/webp' ? 'webp' : 'jpg' };
      }
      if (Math.max(canvas.width, canvas.height) <= MIN_DIMENSION) break;
      scale = Math.max(MIN_DIMENSION / Math.max(width, height), scale * 0.75);
    }
    if (best && best.size <= MAX_UPLOAD_BYTES) return { blob: best, extension: best.type === 'image/webp' ? 'webp' : 'jpg' };
    throw new Error('No se pudo reducir la foto a 512 KB. Prueba con otra imagen.');
  } finally { URL.revokeObjectURL(url); }
}
