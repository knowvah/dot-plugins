// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { parseXdot } from '../src/logic/xdot.js';
import { createExactCanvas } from '../src/render/exact-canvas.js';
import { pngOf } from './helpers/images.js';
import { setSize } from './helpers/fake-canvas.js';
import { recordingContext } from './helpers/recording-context.js';

const FRAME = { unit: 0.01, left: -0.5, bottom: -0.25, turned: false };
const GEOMETRY = { frame: FRAME, backdrop: [], images: new Map() };
let container: HTMLElement;
let log: string[];

beforeEach(() => {
  const recorder = recordingContext();
  log = recorder.log;
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(recorder.context as never);
  vi.stubGlobal('devicePixelRatio', 2);
  container = document.createElement('div');
  setSize(container, 300, 200);
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

it('puts points of the file where the graphics card puts them, on a sharp screen', () => {
  createExactCanvas(container, GEOMETRY).draw({ cx: 0.25, cy: 0, scale: 100 }, [parseXdot('e 1 2 3 4 '), parseXdot('e 5 6 7 8 ')]);
  const canvas = container.querySelector('canvas')!;
  expect([canvas.width, canvas.height]).toEqual([600, 400]);
  // Point 0,0 of the file is at -0.5,-0.25: left of the middle by 75 pixels, and below it by 25.
  expect(log).toContain('setTransform 2 0 0 -2 150 250');
  expect(log.filter((entry) => entry.startsWith('ellipse')).map((entry) => entry.split(' ').slice(1, 3))).toEqual([['1', '2'], ['5', '6']]);
});

it('turns the drawing a quarter to the left', () => {
  const geometry = { ...GEOMETRY, frame: { ...FRAME, turned: true } };
  createExactCanvas(container, geometry).draw({ cx: 0.25, cy: 0, scale: 100 }, [parseXdot('e 1 2 3 4 ')]);
  // What pointed right points up, and what pointed up points left.
  expect(log).toContain('setTransform 0 -2 -2 0 150 250');
});

it('draws the page and its clusters behind the rest, and also without the rest', () => {
  const bounds = { minX: -1, minY: -1, maxX: 1, maxY: 1 };
  const canvas = createExactCanvas(container, { ...GEOMETRY, backdrop: [{ steps: ['e 9 9 1 1 '], bounds }] });
  const ovals = () => log.splice(0).filter((entry) => entry.startsWith('ellipse')).map((entry) => entry.split(' ')[1]);
  const view = { cx: 0, cy: 0, scale: 100 };
  canvas.draw(view, [parseXdot('e 1 2 3 4 ')]);
  expect(ovals()).toEqual(['9', '1']);
  canvas.draw(view, undefined);
  expect(ovals()).toEqual(['9']);
});

it('is cleared once when there is nothing to draw', () => {
  const canvas = createExactCanvas(container, GEOMETRY);
  const view = { cx: 0, cy: 0, scale: 100 };
  canvas.draw(view, undefined);
  expect(log).toEqual([]);
  canvas.draw(view, []);
  log.length = 0;
  canvas.draw(view, undefined);
  canvas.draw(view, undefined);
  expect(log.filter((entry) => entry.startsWith('clearRect'))).toHaveLength(1);
  canvas.destroy();
  expect(container.childElementCount).toBe(0);
});

it('can go without the page and its clusters for a while', () => {
  const backdrop = [{ steps: ['e 9 9 1 1 '], bounds: { minX: -1, minY: -1, maxX: 1, maxY: 1 } }];
  const canvas = createExactCanvas(container, { ...GEOMETRY, backdrop });
  const ovals = () => log.splice(0).filter((entry) => entry.startsWith('ellipse')).length;
  const view = { cx: 0, cy: 0, scale: 100 };
  canvas.setBackdrop([]);
  canvas.draw(view, undefined);
  expect(ovals()).toBe(0);
  canvas.setBackdrop(backdrop);
  canvas.draw(view, undefined);
  expect(ovals()).toBe(1);
});

describe('images', () => {
  const view = { cx: 0, cy: 0, scale: 100 };
  const drawing = [parseXdot('I 0 0 9 9 9 -_image_0_ I 9 9 9 9 9 -_image_1_ ')];
  const image = { type: 'image/png', bytes: new Uint8Array(pngOf(1, 1, [0, 0, 0, 255])), pixels: 1 };
  const images = new Map([['_image_0_', image], ['_image_1_', image]]);
  const close = vi.fn();
  const drawn = () => log.splice(0).filter((entry) => entry.startsWith('drawImage')).length;
  let frames: (() => void)[];
  beforeEach(() => {
    frames = [];
    close.mockClear();
    vi.stubGlobal('requestAnimationFrame', (callback: () => void) => frames.push(callback));
    vi.stubGlobal('cancelAnimationFrame', () => void (frames = []));
    vi.stubGlobal('createImageBitmap', async () => ({ width: 1, height: 1, close }));
  });

  it('draws the rest first, then everything once more with the images', async () => {
    const canvas = createExactCanvas(container, { ...GEOMETRY, images });
    canvas.draw(view, drawing);
    expect(drawn()).toBe(0);
    await vi.waitFor(() => expect(frames).toHaveLength(1));
    await new Promise((resolve) => setTimeout(resolve));
    expect(frames).toHaveLength(1);
    frames[0]!();
    expect(drawn()).toBe(2);
    canvas.destroy();
    expect(close).toHaveBeenCalledTimes(2);
  });

  it('does not draw after it has ended', async () => {
    const canvas = createExactCanvas(container, { ...GEOMETRY, images });
    canvas.draw(view, drawing);
    await vi.waitFor(() => expect(frames).toHaveLength(1));
    canvas.destroy();
    expect(frames).toEqual([]);
  });
});
