// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createGlide, type Glide, type Motion } from '../src/view/glide.js';
import { stubFrames, stubReducedMotion } from './helpers/frames.js';

const STEP = 60;
const ZOOM_STEP = 1.25;
let frames: ReturnType<typeof stubFrames>;
let glide: Glide;
let moved: { x: number; y: number; zoom: number };

beforeEach(() => {
  frames = stubFrames();
  stubReducedMotion(false);
  moved = { x: 0, y: 0, zoom: 1 };
  glide = createGlide({
    pan(dx, dy) {
      moved.x += dx;
      moved.y += dy;
    },
    zoom: (factor) => void (moved.zoom *= factor),
  });
});
afterEach(() => vi.unstubAllGlobals());

const tap = (motion: Motion, isFast = false) => {
  glide.press(motion, isFast);
  glide.release(motion);
  frames.run(500);
};

describe('a tap', () => {
  it.each([
    ['left', STEP, 0], ['right', -STEP, 0], ['up', 0, STEP], ['down', 0, -STEP],
  ] as const)('to the %s makes one whole step', (motion, x, y) => {
    tap(motion);
    expect(moved.x).toBeCloseTo(x, 6);
    expect(moved.y).toBeCloseTo(y, 6);
    expect(moved.zoom).toBe(1);
    expect(frames.isIdle()).toBe(true);
  });

  it('zooms by one step, and back', () => {
    tap('in');
    expect(moved.zoom).toBeCloseTo(ZOOM_STEP, 6);
    tap('out');
    expect(moved.zoom).toBeCloseTo(1, 6);
  });

  it('goes three times as far when fast', () => {
    tap('left', true);
    expect(moved.x).toBeCloseTo(3 * STEP, 6);
  });
});

describe('holding', () => {
  it.each([4, 10, 20])('moves equally far with a frame every %d ms', (every) => {
    glide.press('left', false);
    frames.run(1000, every);
    // 0.9 pixels per millisecond, give or take the first frame.
    expect(moved.x).toBeGreaterThan(880);
    expect(moved.x).toBeLessThan(915);
  });

  it('moves in two directions at once, and ends each when it is let go', () => {
    glide.press('left', false);
    glide.press('up', false);
    frames.run(200);
    expect(moved.x).toBeCloseTo(moved.y, 6);
    glide.release('up');
    const { y } = moved;
    frames.run(200);
    expect(moved.y).toBe(y);
    expect(moved.x).toBeGreaterThan(y + 100);
    glide.release('left');
    frames.run(20);
    expect(frames.isIdle()).toBe(true);
  });

  it('is not sped up by keys that repeat', () => {
    glide.press('left', false);
    for (let i = 0; i < 10; i++) glide.press('left', false);
    glide.release('left');
    frames.run(500);
    expect(moved.x).toBeCloseTo(STEP, 6);
  });

  it('does not jump after a long pause', () => {
    glide.press('left', false);
    frames.run(10);
    const { x } = moved;
    frames.run(5000, 5000);
    expect(moved.x - x).toBeCloseTo(45, 6);
  });

  it('stops at once when told to', () => {
    glide.press('left', false);
    frames.run(20);
    const { x } = moved;
    glide.stop();
    frames.run(100);
    expect(moved.x).toBe(x);
    expect(frames.isIdle()).toBe(true);
  });
});

it('steps without motion for readers who prefer that', () => {
  stubReducedMotion(true);
  glide.press('right', false);
  glide.press('right', false);
  expect(moved.x).toBeCloseTo(-2 * STEP, 6);
  glide.press('in', false);
  expect(moved.zoom).toBeCloseTo(ZOOM_STEP, 6);
  expect(frames.isIdle()).toBe(true);
});
