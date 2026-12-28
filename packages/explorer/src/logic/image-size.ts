/** Finds out how large an image will be from its header, so that a huge one is never decoded. */

/** An image from the file, not decoded yet. */
export interface EmbeddedImage {
  type: string;
  bytes: Uint8Array<ArrayBuffer>;
  /** What it will take in memory once decoded. */
  pixels: number;
}
/** By the name that drawing steps use. */
export type EmbeddedImages = ReadonlyMap<string, EmbeddedImage>;

/** The largest single image: 64 MB once decoded. */
export const MAX_IMAGE_PIXELS = 4_096 ** 2;
/** An SVG is drawn once, with its longer side this many pixels, and then treated like any other image. */
export const SVG_SIDE = 512;

const PNG_START = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];
const PNG_WIDTH_AT = 16;
const JPEG_START = [0xff, 0xd8];
const JPEG_MARK = 0xff;
/** In a frame header, after its mark, length and precision. The width follows. */
const JPEG_HEIGHT_AT = 5;
/** Between 0xc0 and 0xcf, these start a table and not a frame. */
const JPEG_TABLES = new Set([0xc4, 0xc8, 0xcc]);

const startsWith = (bytes: Uint8Array, start: readonly number[]) => start.every((byte, i) => bytes[i] === byte);
const viewOf = ({ buffer, byteOffset, byteLength }: Uint8Array) => new DataView(buffer, byteOffset, byteLength);

function pngPixels(bytes: Uint8Array): number | undefined {
  if (!startsWith(bytes, PNG_START) || bytes.length < PNG_WIDTH_AT + 8) return undefined;
  const view = viewOf(bytes);
  return view.getUint32(PNG_WIDTH_AT) * view.getUint32(PNG_WIDTH_AT + 4);
}

function jpegPixels(bytes: Uint8Array): number | undefined {
  if (!startsWith(bytes, JPEG_START)) return undefined;
  const view = viewOf(bytes);
  let at = JPEG_START.length;
  while (at + JPEG_HEIGHT_AT + 4 <= bytes.length && bytes[at] === JPEG_MARK) {
    const kind = bytes[at + 1]!;
    if (kind === JPEG_MARK) at++; // Padding.
    else if (kind >= 0xc0 && kind <= 0xcf && !JPEG_TABLES.has(kind)) {
      return view.getUint16(at + JPEG_HEIGHT_AT) * view.getUint16(at + JPEG_HEIGHT_AT + 2);
    } else at += 2 + view.getUint16(at + 2);
  }
  return undefined;
}

/** The types of image that are drawn, and how many pixels one takes. Undefined if it is broken. */
export const PIXELS_OF: ReadonlyMap<string, (bytes: Uint8Array) => number | undefined> = new Map([
  ['image/png', pngPixels],
  ['image/jpeg', jpegPixels],
  ['image/svg+xml', () => SVG_SIDE ** 2],
]);
