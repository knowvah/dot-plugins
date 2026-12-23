import { expect, it } from 'vitest';
import { distanceToOutline, OUTLINE } from '../src/logic/outline.js';

const RADIUS = { x: 40, y: 20 };

it('measures from an oval', () => {
  const distance = (dx: number, dy: number) => distanceToOutline(OUTLINE.oval, RADIUS, dx, dy);
  expect(distance(40, 0)).toBe(0);
  expect(distance(0, -20)).toBe(0);
  expect(distance(45, 0)).toBeCloseTo(5);
  expect(distance(0, 23)).toBeCloseTo(3);
  expect(distance(0, 0)).toBe(-20);
  expect(distance(10, 5)).toBeLessThan(0);
  // A corner of the box around it is well outside.
  expect(distance(40, 20)).toBeGreaterThan(5);
});

it.each([OUTLINE.box, OUTLINE.none])('measures from a box: %d', (outline) => {
  const distance = (dx: number, dy: number) => distanceToOutline(outline, RADIUS, dx, dy);
  expect([distance(40, 20), distance(-45, 0), distance(43, 24)]).toEqual([0, 5, 5]);
  expect([distance(0, 0), distance(38, 0)]).toEqual([-20, -2]);
});
