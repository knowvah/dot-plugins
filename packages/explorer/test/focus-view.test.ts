// @vitest-environment jsdom
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import type { DataClient } from '../src/data/client.js';
import { createFocus, type FocusedGraph, focusSource } from '../src/data/focus.js';
import { buildEdgeIndex, buildNodeIndex } from '../src/data/spatial.js';
import { type Point, toScreen } from '../src/logic/camera.js';
import { MAX_EXACT } from '../src/view/exact.js';
import { createViewer } from '../src/view/explorer.js';
import { setSize, stubCanvas } from './helpers/fake-canvas.js';
import { fakeFisheye } from './helpers/fake-fisheye.js';
import { fakeRenderers } from './helpers/fake-renderer.js';
import { stubFrames, stubReducedMotion } from './helpers/frames.js';
import { sceneOf } from './helpers/scenes.js';

const SIZE = { width: 1000, height: 800 };
const chain = (count: number) => `graph { node [width=0.5, height=0.5]; ${Array.from({ length: count }, (_, i) =>
  `n${i} [pos="${i * 100},0"];${i > 0 ? ` n${i - 1} -- n${i};` : ''}`).join(' ')} }`;

let container: HTMLElement;
let canvas: ReturnType<typeof stubCanvas>;
let frames: ReturnType<typeof stubFrames>;
const settle = () => new Promise((resolve) => setTimeout(resolve));
const nextFrame = () => frames.run(16, 16);
const finishMoving = () => frames.run(800, 16);

beforeEach(() => {
  canvas = stubCanvas();
  frames = stubFrames();
  stubReducedMotion(false);
  container = document.createElement('div');
  vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockReturnValue(SIZE.width);
  vi.spyOn(HTMLElement.prototype, 'clientHeight', 'get').mockReturnValue(SIZE.height);
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

async function openChain(count = 12, source = chain(count)) {
  const scene = sceneOf(source);
  const focusOn = createFocus(focusSource(scene), fakeFisheye);
  const focus = vi.fn<DataClient['focus']>(async (node, from) => focusOn(node, from));
  const details = vi.fn<DataClient['details']>(async () => ({ names: ['a'], attributes: [] }));
  const drawings = vi.fn<DataClient['drawings']>(async () => undefined);
  const client: DataClient = {
    load: async () => ({ type: 'ready', scene, index: buildNodeIndex(scene), edgeIndex: buildEdgeIndex(scene) }),
    search: async () => ({ nodes: Uint32Array.of(9, 10), names: ['n9', 'n10'] }),
    drawings, close: vi.fn(), focus, details,
  };
  const { all, create } = fakeRenderers();
  const explorer = createViewer(container, { client, createRenderer: create, onError: vi.fn() });
  await explorer.open(new ArrayBuffer(1));
  nextFrame();
  const renderer = all[0]!;
  const stage = container.querySelector<HTMLElement>('[tabindex="0"]')!;
  const view = () => renderer.views.at(-1)!;
  const press = (key: string) => stage.dispatchEvent(new KeyboardEvent('keydown', { key, code: key, bubbles: true }));
  /** Where a node of the scene that is shown is on the stage. */
  const placeOf = (dot: number): Point => {
    const { positions } = renderer.scene!;
    return toScreen(view(), SIZE, { x: positions[dot * 2]!, y: positions[dot * 2 + 1]! });
  };
  const click = async ({ x, y }: Point) => {
    stage.setPointerCapture = () => {};
    for (const type of ['pointerdown', 'pointerup']) stage.dispatchEvent(new PointerEvent(type, { pointerId: 1, clientX: x, clientY: y }));
    await settle();
  };
  const turnOn = async () => {
    press('f');
    await settle();
  };
  const button = container.querySelector<HTMLElement>('button[aria-label^="Focus"]')!;
  return { explorer, renderer, stage, view, press, placeOf, click, turnOn, button, focus, details, drawings, scene };
}

it('glides to the graph around the node in the middle, and back with a second press', async () => {
  const { renderer, view, press, turnOn, button, focus, scene } = await openChain();
  const whole = view();
  await turnOn();
  expect(focus.mock.calls).toEqual([[5, undefined]]);
  expect(button.getAttribute('aria-pressed')).toBe('true');
  nextFrame();
  // Everything starts where it was: here, merged dots start in the middle of their nodes.
  const start = renderer.scene!;
  expect(start.nodeCount).toBe(9);
  const node5 = 5;
  expect(view().cx - start.positions[node5 * 2]!).toBeCloseTo(whole.cx - scene.positions[10]!);
  finishMoving();
  expect(frames.isIdle()).toBe(true);
  const { positions, geometry: { bounds, backdrop } } = renderer.scene!;
  expect([...positions.subarray(node5 * 2, node5 * 2 + 2)]).toEqual([0, 0]);
  expect(view().cx).toBeCloseTo((bounds.minX + bounds.maxX) / 2);
  expect(backdrop).toEqual([]);
  expect(renderer.drawing!.flat().filter(({ op }) => op === 'text')).toHaveLength(8);

  press('f');
  nextFrame();
  expect(renderer.scene).toBe(scene);
  expect(view()).toEqual(whole);
  expect(button.getAttribute('aria-pressed')).toBe('false');
});

it('moves the focus with a click, also to a node inside a merged dot', async () => {
  const { renderer, click, placeOf, turnOn, focus } = await openChain();
  await turnOn();
  finishMoving();
  expect(focus).toHaveBeenCalledTimes(1);
  // Dots 0 to 7 are nodes, and 8 to 11 are merged.
  await click(placeOf(8));
  expect(focus.mock.lastCall).toEqual([8, 5]);
  expect(renderer.marks.selected).toEqual({ kind: 'node', index: expect.any(Number) });
  nextFrame();
  // On the way, 0 to 3 merge and 8 to 11 split.
  expect(renderer.scene!.nodeCount).toBe(12);
  finishMoving();
  const { selected } = renderer.marks;
  expect([...renderer.scene!.positions.subarray(selected!.index * 2, selected!.index * 2 + 2)]).toEqual([0, 0]);
});

it('keeps the focus when empty space is clicked, but clears the selection', async () => {
  const { renderer, click, placeOf, turnOn, focus } = await openChain();
  await turnOn();
  finishMoving();
  await click(placeOf(2));
  finishMoving();
  await click({ x: 500, y: 20 });
  expect(renderer.marks.selected).toBeUndefined();
  expect(focus).toHaveBeenCalledTimes(2);
  expect(renderer.scene!.nodeCount).toBeLessThan(12);
});

it('starts at the selected node, or at the tail of the selected edge', async () => {
  const first = await openChain();
  await first.click(first.placeOf(3));
  await first.turnOn();
  expect(first.focus.mock.calls).toEqual([[3, undefined]]);
  first.explorer.dispose();
  const second = await openChain();
  const [a, b] = [second.placeOf(7), second.placeOf(8)];
  await second.click({ x: (a.x + b.x) / 2, y: a.y });
  expect(second.renderer.marks.selected).toEqual({ kind: 'edge', index: 7 });
  await second.turnOn();
  expect(second.focus.mock.calls).toEqual([[7, undefined]]);
  nextFrame();
  expect(second.renderer.marks.selected!.kind).toBe('node');
});

it('follows the search, and marks the dots that hold a match', async () => {
  Element.prototype.scrollIntoView = () => {};
  const { renderer, press, turnOn, focus, view } = await openChain();
  await turnOn();
  finishMoving();
  press('/');
  const input = container.querySelector('input')!;
  input.value = 'n';
  input.dispatchEvent(new InputEvent('input'));
  await settle();
  expect([...renderer.marks.matches]).toEqual([8]);
  input.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter' }));
  await settle();
  expect(focus.mock.lastCall).toEqual([9, 5]);
  finishMoving();
  expect(renderer.marks.matches).toHaveLength(2);
  expect(view()).toMatchObject({ cx: 0, cy: 0 });
});

it('shows only the latest of several quick clicks', async () => {
  const { focus, renderer, press } = await openChain();
  const answers: ((focused: FocusedGraph | undefined) => void)[] = [];
  const real = focus.getMockImplementation()!;
  focus.mockImplementation(() => new Promise((resolve) => answers.push(resolve)));
  const stage = container.querySelector<HTMLElement>('[tabindex="0"]')!;
  press('f');
  expect(stage.style.cursor).toBe('progress');
  // Off again before the answer.
  press('f');
  expect(stage.style.cursor).toBe('');
  answers[0]!(await real(5));
  await settle();
  nextFrame();
  expect(renderer.scene!.nodeCount).toBe(12);
  // On, and the worker ends.
  press('f');
  answers[1]!(undefined);
  await settle();
  expect(stage.style.cursor).toBe('');
  expect(container.querySelector('button[aria-label^="Focus"]')!.getAttribute('aria-pressed')).toBe('false');
});

it('lets the user move the graph while it glides', async () => {
  const { view, press, turnOn, stage } = await openChain();
  await turnOn();
  nextFrame();
  frames.run(96, 16);
  stage.dispatchEvent(new WheelEvent('wheel', { deltaY: -100, clientX: 500, clientY: 400 }));
  nextFrame();
  const mine = view();
  finishMoving();
  expect(view()).toEqual(mine);
  press('0');
  nextFrame();
  expect(view()).not.toEqual(mine);
});

it('still ends at the whole graph if the size changes on the way', async () => {
  const { view, turnOn, stage, press } = await openChain();
  await turnOn();
  nextFrame();
  setSize(stage, 500, 800);
  canvas.resize();
  finishMoving();
  const settled = view();
  press('0');
  nextFrame();
  expect(settled).toEqual(view());
});

it('moves the node clear of its details, once it is where it is going', async () => {
  vi.spyOn(HTMLElement.prototype, 'offsetLeft', 'get').mockReturnValue(300);
  vi.spyOn(HTMLElement.prototype, 'offsetHeight', 'get').mockReturnValue(600);
  const { click, placeOf, turnOn, renderer } = await openChain();
  await click(placeOf(6));
  await turnOn();
  await click(placeOf(renderer.marks.selected!.index));
  finishMoving();
  expect(placeOf(renderer.marks.selected!.index).x).toBeCloseTo(260);
});

it('changes at once for those who prefer less motion', async () => {
  stubReducedMotion(true);
  const { renderer, turnOn } = await openChain();
  await turnOn();
  nextFrame();
  expect(frames.isIdle()).toBe(true);
  expect(renderer.scene!.nodeCount).toBe(9);
  expect(renderer.scene!.positions[10]).toBe(0);
});

it('leaves a crowd to the graphics card, also on the way', async () => {
  const { renderer, turnOn } = await openChain(MAX_EXACT * 3);
  await turnOn();
  nextFrame();
  expect(renderer.scene!.nodeCount).toBeGreaterThan(MAX_EXACT / 2);
  expect(renderer.drawing).toBeUndefined();
  finishMoving();
  expect(renderer.drawing).toBeUndefined();
});

it('shows simple dots until the drawings of the nodes have arrived', async () => {
  const { renderer, turnOn, drawings } = await openChain(12, chain(12).replace('node [', 'node [_draw_=" ", '));
  expect(renderer.drawing).toBeUndefined();
  let arrive!: () => void;
  drawings.mockImplementation(({ nodes }) => new Promise((resolve) => {
    arrive = () => resolve({ nodes: [...nodes].map((node) => [`T 0 0 0 0 2 -${String(node).padStart(2, 'n')} `]), edges: [] });
  }));
  await turnOn();
  finishMoving();
  expect(drawings.mock.lastCall![0].nodes).toEqual(Uint32Array.of(0, 1, 2, 3, 4, 5, 6, 7));
  expect(renderer.drawing).toBeUndefined();
  arrive();
  await settle();
  nextFrame();
  expect(renderer.drawing!.flat().flatMap((step) => (step.op === 'text' ? step.text : []))).toHaveLength(8);
});

it('counts lines as well as dots when it decides what is a crowd', async () => {
  // Every node leads to each of the first 60.
  const count = 200;
  const lines = Array.from({ length: count }, (_, i) => `n${i} -- {${Array.from({ length: Math.min(i, 60) }, (_, j) => `n${j}`).join(' ')}};`);
  const nodes = Array.from({ length: count }, (_, i) => `n${i} [pos="${i * 100},0"];`);
  const { renderer, press, turnOn } = await openChain(count, `graph { ${nodes.join(' ')} ${lines.join(' ')} }`);
  await turnOn();
  finishMoving();
  const { nodeCount, edgeCount } = renderer.scene!;
  expect(nodeCount + edgeCount).toBeLessThan(MAX_EXACT);
  expect(renderer.drawing).toHaveLength(nodeCount + edgeCount);
  press('f');
  nextFrame();
  expect(renderer.scene!.edgeCount).toBeGreaterThan(MAX_EXACT);
  expect(renderer.drawing).toBeUndefined();
});

it('does nothing in an empty graph, and forgets a question when closed', async () => {
  const empty = await openChain(0);
  empty.press('f');
  expect(empty.focus).not.toHaveBeenCalled();
  empty.explorer.dispose();
  const { focus, press, explorer, renderer } = await openChain();
  focus.mockImplementation(async () => undefined);
  press('f');
  explorer.dispose();
  await settle();
  expect(frames.isIdle()).toBe(true);
  expect(renderer.scene!.nodeCount).toBe(12);
});
