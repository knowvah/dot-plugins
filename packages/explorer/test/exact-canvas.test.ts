// @vitest-environment jsdom
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { parseXdot } from '../src/logic/xdot.js';
import { createExactCanvas } from '../src/render/exact-canvas.js';
import { setSize } from './helpers/fake-canvas.js';
import { recordingContext } from './helpers/recording-context.js';

const FRAME = { unit: 0.01, left: -0.5, bottom: -0.25 };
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
  createExactCanvas(container, FRAME).draw({ cx: 0.25, cy: 0, scale: 100 }, [parseXdot('e 1 2 3 4 '), parseXdot('e 5 6 7 8 ')]);
  const canvas = container.querySelector('canvas')!;
  expect([canvas.width, canvas.height]).toEqual([600, 400]);
  // Point 0,0 of the file is at -0.5,-0.25: left of the middle by 75 pixels, and below it by 25.
  expect(log).toContain('setTransform 2 0 0 -2 150 250');
  expect(log.filter((entry) => entry.startsWith('ellipse')).map((entry) => entry.split(' ').slice(1, 3))).toEqual([['1', '2'], ['5', '6']]);
});

it('is cleared once when there is nothing to draw', () => {
  const canvas = createExactCanvas(container, FRAME);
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
