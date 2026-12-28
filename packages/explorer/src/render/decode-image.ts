import { type EmbeddedImage, SVG_SIDE } from '../logic/image-size.js';

export interface DecodedImage {
  source: CanvasImageSource;
  /** Gives the memory back. The image cannot be drawn after this. */
  free(): void;
}
export type DecodeImage = (image: EmbeddedImage) => Promise<DecodedImage>;

const SVG = 'image/svg+xml';

/**
 * Only an image element can read SVG, and there it runs no scripts and loads nothing. A page with a content policy
 * must allow `img-src blob:` for it. The other types need nothing.
 */
async function decodeSvg(blob: Blob): Promise<DecodedImage> {
  const url = URL.createObjectURL(blob);
  try {
    const image = new Image();
    image.src = url;
    await image.decode();
    // Some browsers report no size for an SVG that does not give one.
    const [width, height] = [image.naturalWidth || 1, image.naturalHeight || 1];
    const zoom = SVG_SIDE / Math.max(width, height);
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(width * zoom));
    canvas.height = Math.max(1, Math.round(height * zoom));
    canvas.getContext('2d')!.drawImage(image, 0, 0, canvas.width, canvas.height);
    return { source: canvas, free: () => void (canvas.width = canvas.height = 0) };
  } finally {
    URL.revokeObjectURL(url);
  }
}

/** Rejects if the image is broken. */
export const decodeImage: DecodeImage = async ({ type, bytes }) => {
  const blob = new Blob([bytes], { type });
  if (type === SVG) return decodeSvg(blob);
  const bitmap = await createImageBitmap(blob);
  return { source: bitmap, free: () => bitmap.close() };
};
