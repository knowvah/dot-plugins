import { expect, it } from 'vitest';
import { MIN_NODE_RADIUS, NODE_RADIUS, nodeRadius } from '../src/logic/sizes.js';

const FITTED = 720;

it('shrinks dots of a large graph when zoomed out, and never past the limits', () => {
  expect(nodeRadius(20, FITTED)).toBe(NODE_RADIUS);
  const large = nodeRadius(148_201, FITTED);
  expect(large).toBeGreaterThan(MIN_NODE_RADIUS);
  expect(large).toBeLessThan(1);
  expect(nodeRadius(148_201, FITTED * 50)).toBe(NODE_RADIUS);
  expect(nodeRadius(148_201, 1)).toBe(MIN_NODE_RADIUS);
});

it('is finite without nodes', () => {
  expect(nodeRadius(0, FITTED)).toBe(NODE_RADIUS);
});
