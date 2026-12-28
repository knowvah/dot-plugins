import { deflateSync } from 'node:zlib';
import { PNG } from 'pngjs';

export const dataUri = (type: string, bytes: Uint8Array) => `data:${type};base64,${Buffer.from(bytes).toString('base64')}`;

/** A PNG in one color. */
export function pngOf(width: number, height: number, color: readonly [number, number, number, number]): Uint8Array {
  const png = new PNG({ width, height });
  for (let i = 0; i < png.data.length; i += 4) png.data.set(color, i);
  return PNG.sync.write(png);
}

/** A PNG with one color above another, to tell which side is up. */
export function twoColorPng(side: number): Uint8Array {
  const png = new PNG({ width: side, height: side });
  for (let i = 0; i < png.data.length; i += 4) png.data.set(i < png.data.length / 2 ? [255, 0, 0, 255] : [0, 0, 255, 255], i);
  return PNG.sync.write(png);
}

/** The header of a PNG that claims this size, with next to nothing behind it. */
export function pngHeader(width: number, height: number): Uint8Array {
  const bytes = Buffer.from(pngOf(1, 1, [0, 0, 0, 255]));
  bytes.writeUInt32BE(width, 16);
  bytes.writeUInt32BE(height, 20);
  return Buffer.concat([bytes, deflateSync('')]);
}

const segment = (marker: number, ...content: number[]) => [0xff, marker, 0, content.length + 2, ...content];
/** As much of a JPEG as its size takes: a comment, a table, then the frame. */
export const jpegHeader = (width: number, height: number) => Uint8Array.from([
  0xff, 0xd8, ...segment(0xfe, 1, 2, 3), 0xff, ...segment(0xc4, 9),
  ...segment(0xc2, 8, height >> 8, height & 255, width >> 8, width & 255, 3), 0xff, 0xda,
]);

export const svgOf = (content: string, size = 'width="20" height="10"') => `<svg xmlns="http://www.w3.org/2000/svg" ${size}>${content}</svg>`;
