import { PNG } from 'pngjs';
import { expect, it } from 'vitest';
import { compareImages } from './helpers/compare-images.js';

/** A white image with one black square. */
function square(left: number, side: number, width = 40): Buffer {
  const image = new PNG({ width, height: 20 });
  image.data.fill(255);
  for (let y = 5; y < 5 + side; y++) {
    for (let x = left; x < left + side; x++) image.data.fill(0, (y * width + x) * 4, (y * width + x) * 4 + 3);
  }
  return PNG.sync.write(image);
}

it('finds no change between equal images', () => {
  expect(compareImages(square(5, 4), square(5, 4)).changed).toBe(0);
});

it('counts the pixels a moved shape left and the ones it now covers', () => {
  const { changed, difference } = compareImages(square(5, 4), square(15, 4));
  expect(changed).toBe(32);
  expect(PNG.sync.read(difference!)).toMatchObject({ width: 40, height: 20 });
});

it('treats a different size as a failure', () => {
  expect(compareImages(square(5, 4), square(5, 4, 41))).toEqual({ changed: Infinity, difference: null });
});
