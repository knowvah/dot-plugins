import { type EmbeddedImage, type EmbeddedImages, MAX_IMAGE_PIXELS } from '../logic/image-size.js';
import { type DecodedImage, decodeImage, type DecodeImage } from './decode-image.js';

/** For all decoded images of a file: 128 MB. */
export const MAX_KEPT_PIXELS = 2 * MAX_IMAGE_PIXELS;

/** One image that is decoded, on its way, or broken. */
interface Entry {
  /** The memory set aside for it. */
  pixels: number;
  decoded?: DecodedImage;
  isFreed: boolean;
}

/** Decodes the images of one file when they are first needed, and forgets those out of use when it needs the room. */
export function createImageStore(images: EmbeddedImages, onArrived: () => void, decode: DecodeImage = decodeImage) {
  const entries = new Map<string, Entry>();
  let kept = 0;

  const free = (name: string, entry: Entry) => {
    entries.delete(name);
    kept -= entry.pixels;
    entry.isFreed = true;
    entry.decoded?.free();
  };
  const start = async (name: string, image: EmbeddedImage) => {
    const entry: Entry = { pixels: image.pixels, isFreed: false };
    entries.set(name, entry);
    kept += entry.pixels;
    try {
      const decoded = await decode(image);
      if (entry.isFreed) return decoded.free();
      entry.decoded = decoded;
    } catch {
      // A broken image is not drawn. Its entry stays, so that it is not tried again, but without any memory.
      if (!entry.isFreed) kept -= entry.pixels;
      entry.pixels = 0;
      return;
    }
    onArrived();
  };
  const makeRoom = (pixels: number, needed: ReadonlySet<string>) => {
    for (const [name, entry] of entries) {
      if (kept + pixels <= MAX_KEPT_PIXELS) return;
      if (entry.pixels > 0 && !needed.has(name)) free(name, entry);
    }
  };
  return {
    /** Call before each drawing, with all the images in it. Those that do not fit beside each other are left out. */
    use(needed: ReadonlySet<string>): void {
      for (const name of needed) {
        const image = images.get(name);
        if (!image || entries.has(name)) continue;
        makeRoom(image.pixels, needed);
        if (kept + image.pixels <= MAX_KEPT_PIXELS) void start(name, image);
      }
    },
    /** Undefined if it is not in the file, broken, left out, or not ready yet. */
    get: (name: string): CanvasImageSource | undefined => entries.get(name)?.decoded?.source,
    destroy(): void {
      for (const [name, entry] of entries) free(name, entry);
    },
  };
}
export type ImageStore = ReturnType<typeof createImageStore>;
