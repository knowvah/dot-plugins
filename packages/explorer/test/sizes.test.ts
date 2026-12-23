import { expect, it } from 'vitest';
import { curvePieces, faded, lineWidth } from '../src/logic/sizes.js';

it('lets lines grow with the graph, but keeps them visible', () => {
  expect(lineWidth(3, 1)).toBe(3);
  expect(lineWidth(0.01, 1)).toBe(1);
});

it('makes lines paler once they are drawn wider than they are', () => {
  expect([2, 0.5, 0.25, 0.001].map(faded)).toEqual([1, 1, 0.5, 0.15]);
});

it('uses more pieces for longer curves, within limits', () => {
  expect(curvePieces(100, 300)).toBe(10);
  expect(curvePieces(100, 3)).toBe(3);
  expect(curvePieces(100, 1e6)).toBe(24);
  expect(curvePieces(0, 30)).toBe(10);
});
