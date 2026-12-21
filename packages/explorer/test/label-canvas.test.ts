// @vitest-environment jsdom
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { createLabelCanvas, createTextMeasurer } from '../src/render/label-canvas.js';
import { setSize, stubCanvas } from './helpers/fake-canvas.js';

let container: HTMLElement;
let stub: ReturnType<typeof stubCanvas>;

beforeEach(() => {
  stub = stubCanvas();
  container = document.createElement('div');
  setSize(container, 300, 200);
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

const LABELS = [
  { text: '<img src=x onerror=alert(1)>', x: 10, y: 20 },
  { text: '東京 & "co"', x: 30, y: 40 },
];

it('draws each text unchanged, and adds no elements for it', () => {
  createLabelCanvas(container).setLabels(LABELS);
  expect(stub.drawn).toEqual(LABELS);
  expect(container.innerHTML).toMatch(/^<canvas[^>]*><\/canvas>$/);
});

it('replaces the labels drawn before', () => {
  const canvas = createLabelCanvas(container);
  canvas.setLabels(LABELS);
  canvas.setLabels([LABELS[1]!]);
  expect(stub.drawn).toEqual([LABELS[1]]);
});

it('is sharp on a high-density screen and lets the pointer through', () => {
  vi.stubGlobal('devicePixelRatio', 2);
  createLabelCanvas(container).setLabels(LABELS);
  const canvas = container.querySelector('canvas')!;
  expect([canvas.width, canvas.height]).toEqual([600, 400]);
  expect(stub.context.setTransform).toHaveBeenLastCalledWith(2, 0, 0, 2, 0, 0);
  expect(canvas.style.pointerEvents).toBe('none');
});

it('follows the size of the container and draws again', () => {
  createLabelCanvas(container).setLabels(LABELS);
  setSize(container, 500, 100);
  stub.context.fillText.mockClear();
  stub.resize();
  const canvas = container.querySelector('canvas')!;
  expect([canvas.width, canvas.height]).toEqual([500, 100]);
  expect(stub.context.fillText).toHaveBeenCalledTimes(LABELS.length);
});

it('draws arrows under the labels, as triangles behind their tips', () => {
  const canvas = createLabelCanvas(container);
  canvas.setLabels(LABELS);
  canvas.setArrows([{ x: 50, y: 60, dx: 1, dy: 0 }]);
  expect(stub.order).toEqual(['fill', 'text', 'text']);
  expect(stub.triangles).toEqual([[50, 60, 42, 63, 42, 57]]);
  canvas.setArrows([]);
  expect(stub.triangles).toEqual([]);
  expect(stub.drawn).toEqual(LABELS);
});

it('does not draw again when there were no arrows and still are none', () => {
  const canvas = createLabelCanvas(container);
  canvas.setLabels(LABELS);
  stub.context.clearRect.mockClear();
  canvas.setArrows([]);
  expect(stub.context.clearRect).not.toHaveBeenCalled();
});

it('leaves nothing behind when destroyed', () => {
  createLabelCanvas(container).destroy();
  expect(container.childElementCount).toBe(0);
  expect(stub.observers.size).toBe(0);
});

it('measures text', () => {
  expect(createTextMeasurer()('abcd')).toBe(24);
});
