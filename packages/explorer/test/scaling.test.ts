import { expect, it } from 'vitest';
import { growsLinearly } from './helpers/scaling.js';

/** Adds up `steps(size)` numbers. The result is used, so the loop cannot be skipped. */
const work = (steps: (size: number) => number) => (size: number) => () => {
  let sum = 0;
  for (let i = 0; i < steps(size); i++) sum += Math.sqrt(i);
  return sum;
};

it('accepts linear work and rejects quadratic work', () => {
  expect(growsLinearly(50_000, work((size) => size))).toBe(true);
  expect(growsLinearly(200, work((size) => size * size))).toBe(false);
});
