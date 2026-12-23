import { describe, expect, it } from 'vitest';
import { centreOn, fitView, panBy, shiftClearOf, type Size, toScene, toScreen, viewBetween, type View, visibleBounds, zoomAt, zoomRange } from '../src/logic/camera.js';
import { seeded } from './helpers/generate.js';

const SIZE: Size = { width: 1280, height: 800 };
const VIEW: View = { cx: 0.1, cy: -0.2, scale: 5_000 };

describe('conversion', () => {
  it('returns the same point after going there and back', () => {
    const random = seeded(2);
    for (let i = 0; i < 100; i++) {
      const point = { x: random() * SIZE.width, y: random() * SIZE.height };
      const back = toScreen(VIEW, SIZE, toScene(VIEW, SIZE, point));
      expect(back.x).toBeCloseTo(point.x, 6);
      expect(back.y).toBeCloseTo(point.y, 6);
    }
  });

  it('puts the centre of the view in the middle, with scene y up and screen y down', () => {
    expect(toScreen(VIEW, SIZE, { x: 0.1, y: -0.2 })).toEqual({ x: 640, y: 400 });
    expect(toScreen({ cx: 0, cy: 0, scale: 100 }, SIZE, { x: 1, y: 1 })).toEqual({ x: 740, y: 300 });
  });

  it('gives the bounds of the screen, with room around them', () => {
    const bounds = visibleBounds({ cx: 0, cy: 0, scale: 100 }, { width: 200, height: 100 }, 50);
    expect(bounds).toEqual({ minX: -1.5, minY: -1, maxX: 1.5, maxY: 1 });
  });
});

describe('fitting', () => {
  const UNIT = 1 / 1_000;
  it.each([
    ['wide', { minX: -0.5, minY: -0.1, maxX: 0.7, maxY: 0.2 }],
    ['tall', { minX: 0, minY: -2, maxX: 0.3, maxY: 3 }],
  ])('puts a %s graph in the middle, inside a margin', (_, bounds) => {
    const view = fitView(bounds, UNIT, SIZE);
    const low = toScreen(view, SIZE, { x: bounds.minX, y: bounds.minY });
    const high = toScreen(view, SIZE, { x: bounds.maxX, y: bounds.maxY });
    expect(low.x + high.x).toBeCloseTo(SIZE.width, 6);
    expect(low.y + high.y).toBeCloseTo(SIZE.height, 6);
    const [width, height] = [(high.x - low.x) / SIZE.width, (low.y - high.y) / SIZE.height];
    expect(Math.max(width, height)).toBeCloseTo(0.9, 6);
  });

  it('does not blow up a small graph', () => {
    const { scale } = fitView({ minX: -0.1, minY: -0.1, maxX: 0.1, maxY: 0.1 }, 1 / 50, SIZE);
    expect(scale / 50).toBeCloseTo(4, 6);
  });

  it('has a usable scale for no nodes, and while the container has no size', () => {
    const nothing = { minX: 0, minY: 0, maxX: 0, maxY: 0 };
    expect(fitView(nothing, UNIT, SIZE)).toEqual({ cx: 0, cy: 0, scale: 720 });
    const { scale } = fitView({ ...nothing, maxX: 1 }, UNIT, { width: 0, height: 0 });
    expect(scale).toBeGreaterThan(0);
    expect(Number.isFinite(scale)).toBe(true);
  });
});

describe('moving', () => {
  it('moves the graph with the pointer', () => {
    const point = { x: 0.05, y: 0.05 };
    const before = toScreen(VIEW, SIZE, point);
    const after = toScreen(panBy(VIEW, 30, -12), SIZE, point);
    expect(after.x - before.x).toBeCloseTo(30, 6);
    expect(after.y - before.y).toBeCloseTo(-12, 6);
  });

  it.each([1.5, 0.4])('keeps the point under the cursor still when zooming by %d', (factor) => {
    const cursor = { x: 200, y: 700 };
    const under = toScene(VIEW, SIZE, cursor);
    const zoomed = zoomAt(VIEW, SIZE, { cursor, factor, range: { min: 1, max: 1e6 } });
    expect(zoomed.scale).toBeCloseTo(VIEW.scale * factor, 6);
    const now = toScreen(zoomed, SIZE, under);
    expect(now.x).toBeCloseTo(cursor.x, 6);
    expect(now.y).toBeCloseTo(cursor.y, 6);
  });

  it('stops at both ends of the range without moving', () => {
    const range = zoomRange({ cx: 0, cy: 0, scale: 720 });
    expect(range.min).toBe(360);
    expect(range.max).toBeGreaterThan(720 * 1_000);
    const cursor = { x: 3, y: 4 };
    const out = zoomAt(VIEW, SIZE, { cursor, factor: 1e-9, range });
    expect(out.scale).toBe(range.min);
    expect(zoomAt(out, SIZE, { cursor, factor: 0.5, range })).toEqual(out);
    expect(zoomAt(VIEW, SIZE, { cursor, factor: Infinity, range }).scale).toBe(range.max);
  });
});

it.each([
  ['under the panel', { left: 700, bottom: 300 }, { x: 900, y: 100 }, -240],
  ['just beside it', { left: 700, bottom: 300 }, { x: 680, y: 100 }, -20],
  ['clear to its left', { left: 700, bottom: 300 }, { x: 600, y: 100 }, 0],
  ['clear below it', { left: 700, bottom: 300 }, { x: 900, y: 350 }, 0],
  ['under a panel that fills the width', { left: 8, bottom: 300 }, { x: 200, y: 100 }, 0],
])('moves a point clear of a panel: %s', (_, corner, point, expected) => {
  expect(shiftClearOf(corner, point, 40)).toBe(expected);
});

describe('bringing a node to the middle', () => {
  const RANGE = { min: 1, max: 5_000 };
  it.each([
    ['zooms in until labels can be read', 100, 1_200, 1_200],
    ['stays as close as it was', 5_000, 1_200, 5_000],
    ['does not go beyond the limit', 100, 1_000_000, 5_000],
  ])('%s', (_, scale, readable, expected) => {
    expect(centreOn({ cx: 0, cy: 0, scale }, { x: 0.2, y: -0.1 }, readable, RANGE)).toEqual({ cx: 0.2, cy: -0.1, scale: expected });
  });
});

describe('a view between two others', () => {
  const [from, to] = [{ cx: 1, cy: -2, scale: 100 }, { cx: 0, cy: 0.5, scale: 400 }];
  const size = { width: 1000, height: 800 };
  const zeroIn = (view: typeof from) => toScreen(view, size, { x: 0, y: 0 });

  it('starts at one and ends at the other', () => {
    expect(viewBetween(from, to, 0)).toEqual(from);
    expect(viewBetween(from, to, 1)).toEqual(to);
  });

  it('zooms evenly, and moves 0,0 in a straight line', () => {
    const half = viewBetween(from, to, 0.5);
    expect(half.scale).toBeCloseTo(200);
    const [a, b, middle] = [zeroIn(from), zeroIn(to), zeroIn(half)];
    expect(middle.x).toBeCloseTo((a.x + b.x) / 2);
    expect(middle.y).toBeCloseTo((a.y + b.y) / 2);
  });
});
