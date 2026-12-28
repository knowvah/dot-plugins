import { parse } from '@knowvah/dot-engine';
import { readGraph } from '@knowvah/dot-engine/api';
import { describe, expect, it } from 'vitest';
import { answer } from '../src/data/answer.js';
import { createColumns } from '../src/data/columns.js';
import { readImages } from '../src/data/images.js';
import { MAX_IMAGE_PIXELS, SVG_SIDE } from '../src/logic/image-size.js';
import { dataUri, jpegHeader, pngHeader, pngOf, svgOf } from './helpers/images.js';

const RED = [255, 0, 0, 255] as const;
const PNG = dataUri('image/png', pngOf(4, 3, RED));
const readerOf = (source: string) => readGraph(parse(source));
const read = (value: string, key = '_image_0_') => readImages(readerOf(`graph { graph [${key}="${value}"]; a }`));

describe('reading embedded images', () => {
  it('unpacks each image, with the number of pixels it will take', () => {
    const images = readImages(readerOf(`graph { graph [_image_0_="${PNG}", _image_12_="${dataUri('image/jpeg', jpegHeader(300, 20))}"] }`));
    expect([...images.keys()]).toEqual(['_image_0_', '_image_12_']);
    expect(images.get('_image_0_')).toEqual({ type: 'image/png', bytes: new Uint8Array(pngOf(4, 3, RED)), pixels: 12 });
    expect(images.get('_image_12_')).toMatchObject({ type: 'image/jpeg', pixels: 6_000 });
  });

  it.each([
    ['base64', dataUri('image/svg+xml', Buffer.from(svgOf('é')))],
    ['percent signs', `data:image/svg+xml,${encodeURIComponent(svgOf('é'))}`],
    ['a character set', `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svgOf('é'))}`],
  ])('reads an SVG written with %s', (_, uri) => {
    const { type, bytes, pixels } = read(uri).get('_image_0_')!;
    expect([type, new TextDecoder().decode(bytes), pixels]).toEqual(['image/svg+xml', svgOf('é'), SVG_SIDE ** 2]);
  });

  it.each([
    ['a URL', 'https://example.com/a.png'], ['a path', '/etc/a.png'], ['another type', dataUri('image/gif', pngOf(1, 1, RED))],
    ['a page', 'data:text/html,<b>'], ['broken base64', 'data:image/png;base64,%%%'], ['broken percent signs', 'data:image/svg+xml,%E0%A4%A'],
    ['a PNG that is none', 'data:image/png;base64,aGVsbG8='], ['a JPEG that is none', dataUri('image/jpeg', pngOf(1, 1, RED))],
    ['a JPEG that ends early', dataUri('image/jpeg', jpegHeader(9, 9).subarray(0, 14))],
    ['no pixels', dataUri('image/png', pngHeader(0, 5))], ['too many pixels', dataUri('image/png', pngHeader(MAX_IMAGE_PIXELS + 1, 1))],
  ])('leaves out %s', (_, value) => {
    expect(read(value).size).toBe(0);
  });

  it('accepts the largest size, and only names of images', () => {
    expect(read(dataUri('image/png', pngHeader(MAX_IMAGE_PIXELS, 1))).size).toBe(1);
    expect(read(PNG, 'image').size).toBe(0);
    expect(read(PNG, '_image_x_').size).toBe(0);
  });
});

it('keeps image data out of search and details', () => {
  const file = { columns: createColumns(readerOf(`graph { graph [_image_0_="${PNG}"]; a [_draw_="I 0 0 1 1 9 -_image_0_ "]; b }`)), focus: () => { throw new Error('Not used here'); } };
  expect(answer(file, { type: 'search', text: 'base64' })).toEqual({ nodes: new Uint32Array(), names: [] });
  expect(answer(file, { type: 'search', text: '_image_' })).toEqual({ nodes: new Uint32Array(), names: [] });
  expect(answer(file, { type: 'details', kind: 'node', index: 0, nodes: [0] })).toEqual({ names: ['a'], attributes: [] });
});
