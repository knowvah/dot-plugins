import { expect, it, vi } from 'vitest';
import type { EmbeddedImage } from '../src/logic/image-size.js';
import type { DecodedImage } from '../src/render/decode-image.js';
import { createImageStore, MAX_KEPT_PIXELS } from '../src/render/image-store.js';

const HALF = MAX_KEPT_PIXELS / 2;
const image = (pixels: number): EmbeddedImage => ({ type: 'image/png', bytes: new Uint8Array(), pixels });

/** `finish` ends the decoding of an image; `free` tells which have been freed. */
function setUp(sizes: Record<string, number>) {
  const images = new Map(Object.entries(sizes).map(([name, pixels]) => [name, image(pixels)]));
  const nameOf = new Map([...images].map(([name, value]) => [value, name]));
  const waiting = new Map<string, { resolve(image: DecodedImage): void; reject(error: Error): void }>();
  const free: string[] = [];
  const decode = vi.fn((value: EmbeddedImage) =>
    new Promise<DecodedImage>((resolve, reject) => void waiting.set(nameOf.get(value)!, { resolve, reject })));
  const onArrived = vi.fn();
  const store = createImageStore(images, onArrived, decode);
  return {
    store, onArrived, free,
    asked: () => decode.mock.calls.map(([value]) => nameOf.get(value)),
    /** What one drawing with these images gets. */
    draw(...names: string[]) {
      store.use(new Set(names));
      return names.map((name) => store.get(name));
    },
    async finish(name: string) {
      const source = { name } as unknown as CanvasImageSource;
      waiting.get(name)!.resolve({ source, free: () => free.push(name) });
      await Promise.resolve();
      return source;
    },
    async fail(name: string) {
      waiting.get(name)!.reject(new Error('broken'));
      await new Promise((resolve) => setTimeout(resolve));
    },
  };
}

it('decodes an image once, however often it is drawn, and tells when it is ready', async () => {
  const { draw, finish, asked, onArrived } = setUp({ a: 1, unused: 1 });
  expect(draw('a', 'a')).toEqual([undefined, undefined]);
  expect(onArrived).not.toHaveBeenCalled();
  const source = await finish('a');
  expect(onArrived).toHaveBeenCalledTimes(1);
  expect(draw('a', 'a')).toEqual([source, source]);
  expect(asked()).toEqual(['a']);
});

it('has nothing for a name that is not in the file', () => {
  const { draw, asked } = setUp({});
  expect(draw('https://example.com/a.png', '/etc/passwd', 'constructor')).toEqual([undefined, undefined, undefined]);
  expect(asked()).toEqual([]);
});

it('tries a broken image only once, and gives its room to others', async () => {
  const { draw, fail, asked, onArrived } = setUp({ a: 2 * HALF, b: 2 * HALF });
  draw('a');
  await fail('a');
  expect(draw('a', 'b')).toEqual([undefined, undefined]);
  expect(asked()).toEqual(['a', 'b']);
  expect(onArrived).not.toHaveBeenCalled();
});

it('frees what is no longer drawn when it needs the room', async () => {
  const { draw, finish, free, asked } = setUp({ a: HALF, b: HALF, c: HALF });
  draw('a', 'b');
  await finish('a');
  await finish('b');
  draw('b', 'c');
  expect(free).toEqual(['a']);
  expect(asked()).toEqual(['a', 'b', 'c']);
  // It is decoded again when it comes back.
  draw('a');
  expect(free).toEqual(['a', 'b']);
  expect(asked()).toEqual(['a', 'b', 'c', 'a']);
});

it('leaves out what does not fit, without freeing what is in use', async () => {
  const { draw, finish, free, asked } = setUp({ a: HALF, b: HALF, c: HALF });
  draw('a', 'b', 'c');
  const [a, b] = [await finish('a'), await finish('b')];
  for (let i = 0; i < 3; i++) expect(draw('a', 'b', 'c')).toEqual([a, b, undefined]);
  expect([free, asked()]).toEqual([[], ['a', 'b']]);
});

it('frees everything at the end, also what is still being decoded', async () => {
  const { store, draw, finish, free, onArrived } = setUp({ a: 1, b: 1 });
  draw('a', 'b');
  await finish('a');
  store.destroy();
  expect(free).toEqual(['a']);
  await finish('b');
  expect(free).toEqual(['a', 'b']);
  expect(onArrived).toHaveBeenCalledTimes(1);
  expect(draw('a')).toEqual([undefined]);
});
