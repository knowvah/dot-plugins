import type { GraphReader } from '@knowvah/dot-engine/api';
import { type EmbeddedImage, type EmbeddedImages, MAX_IMAGE_PIXELS, PIXELS_OF } from '../logic/image-size.js';

/** The attribute of the graph that holds one image. This is how plantuml-engine writes them. */
const NAME = /^_image_\d+_$/;
const DATA_URI = /^data:([a-z+/]+)(?:;charset=[\w-]+)?(;base64)?,/i;

function bytesOf(data: string, isBase64: boolean): Uint8Array<ArrayBuffer> | undefined {
  try {
    if (!isBase64) return new TextEncoder().encode(decodeURIComponent(data));
    return Uint8Array.from(atob(data), (character) => character.charCodeAt(0));
  } catch {
    // Both throw only if the text is malformed. Such an image is left out, like any other broken one.
    return undefined;
  }
}

function readImage(uri: string): EmbeddedImage | undefined {
  const [start, type = '', base64] = DATA_URI.exec(uri) ?? [];
  const measure = PIXELS_OF.get(type.toLowerCase());
  if (start === undefined || !measure) return undefined;
  const bytes = bytesOf(uri.slice(start.length), base64 !== undefined);
  const pixels = bytes && measure(bytes);
  if (!bytes || !pixels || pixels > MAX_IMAGE_PIXELS) return undefined;
  return { type: type.toLowerCase(), bytes, pixels };
}

/**
 * The images whose data is in the file. Only these are ever drawn: a step that names anything else, such as a URL
 * or a path, finds nothing, so a file cannot make the viewer load something.
 */
export function readImages(reader: GraphReader): EmbeddedImages {
  const images = new Map<string, EmbeddedImage>();
  for (const { key, value } of reader.attributes()) {
    const image = NAME.test(key) ? readImage(value) : undefined;
    if (image) images.set(key, image);
  }
  return images;
}
