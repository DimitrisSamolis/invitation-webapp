/**
 * Shrinks an uploaded photo before it is saved with the invitation.
 * Phone photos are often 3-10 MB; guests download the image every time they open the invitation,
 * so we resize to a sensible size and re-encode as JPEG.
 */

export interface CompressOptions {
  /** Longest side in pixels */
  maxDimension: number;
  /** Target size of the encoded image */
  maxBytes: number;
  /** Animated GIFs are kept as-is (re-encoding would drop the animation) up to this size */
  maxGifBytes: number;
}

export const DEFAULT_COMPRESS_OPTIONS: CompressOptions = {
  maxDimension: 1920,
  maxBytes: 900 * 1024,
  maxGifBytes: 2 * 1024 * 1024
};

export class ImageCompressError extends Error {
  constructor(public readonly reason: 'decode' | 'too-large') {
    super(reason);
  }
}

/** Approximate decoded size of a base64 data URL */
export function dataUrlBytes(dataUrl: string): number {
  const base64 = dataUrl.slice(dataUrl.indexOf(',') + 1);
  return Math.floor(base64.length * 3 / 4);
}

function readAsDataUrl(file: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result as string);
    reader.onerror = () => reject(new ImageCompressError('decode'));
    reader.readAsDataURL(file);
  });
}

function loadImage(file: File): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => { URL.revokeObjectURL(url); resolve(img); };
    img.onerror = () => { URL.revokeObjectURL(url); reject(new ImageCompressError('decode')); };
    img.src = url;
  });
}

function encode(img: HTMLImageElement, maxDimension: number, quality: number): string {
  const scale = Math.min(1, maxDimension / Math.max(img.naturalWidth, img.naturalHeight));
  const width = Math.max(1, Math.round(img.naturalWidth * scale));
  const height = Math.max(1, Math.round(img.naturalHeight * scale));

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new ImageCompressError('decode');

  // JPEG has no transparency; use white instead of black behind transparent PNGs
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, width, height);
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(img, 0, 0, width, height);
  return canvas.toDataURL('image/jpeg', quality);
}

/** Returns a JPEG data URL (or the original GIF) small enough to store with the invitation. */
export async function compressImage(file: File, options: CompressOptions = DEFAULT_COMPRESS_OPTIONS): Promise<string> {
  if (file.type === 'image/gif') {
    if (file.size > options.maxGifBytes) throw new ImageCompressError('too-large');
    return readAsDataUrl(file);
  }

  const img = await loadImage(file);

  // Lower the quality first, then the size, until it fits
  let dimension = options.maxDimension;
  let best = '';
  for (let attempt = 0; attempt < 4; attempt++) {
    for (const quality of [0.85, 0.75, 0.65]) {
      best = encode(img, dimension, quality);
      if (dataUrlBytes(best) <= options.maxBytes) return best;
    }
    dimension = Math.round(dimension * 0.75);
  }
  return best;
}
