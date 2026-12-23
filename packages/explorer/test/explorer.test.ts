// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createDataClient } from '../src/data/client.js';
import type { Details, FinalReply } from '../src/data/protocol.js';
import { buildEdgeIndex, buildNodeIndex } from '../src/data/spatial.js';
import { createExplorer } from '../src/index.js';
import type { ExplorerOptions } from '../src/types.js';
import { createViewer } from '../src/view/explorer.js';
import { setSize, stubCanvas } from './helpers/fake-canvas.js';
import { type FakeRenderer, fakeRenderers } from './helpers/fake-renderer.js';
import { fakeWorkers } from './helpers/fake-worker.js';
import { stubFrames, stubReducedMotion } from './helpers/frames.js';
import { sceneOf } from './helpers/scenes.js';

const FILE = () => new ArrayBuffer(8);
const MARKUP = '<b onclick="alert(1)">bold</b>';

let container: HTMLElement;
let canvas: ReturnType<typeof stubCanvas>;
let frames: ReturnType<typeof stubFrames>;
const nextFrame = () => frames.run(16, 16);
/** Long enough for a tapped key to finish its step. */
const finishMoving = () => frames.run(320, 16);

beforeEach(() => {
  canvas = stubCanvas();
  frames = stubFrames();
  stubReducedMotion(false);
  container = document.createElement('div');
  // jsdom has no layout: every element is 1000 by 800.
  vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockReturnValue(1000);
  vi.spyOn(HTMLElement.prototype, 'clientHeight', 'get').mockReturnValue(800);
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

function readyReply(source: string): FinalReply {
  const scene = sceneOf(source);
  return { type: 'ready', scene, index: buildNodeIndex(scene), edgeIndex: buildEdgeIndex(scene) };
}
/** Nodes without a size, so that the fitted graph is exactly 900 pixels wide. */
const PAIR = 'digraph { node [width=0, height=0]; a [pos="0,0"]; b [pos="1000,0"]; a -> b }';

function setUp(mount?: () => Promise<void>, options: Partial<ExplorerOptions> = {}) {
  const workers = fakeWorkers();
  const renderers = fakeRenderers(mount);
  const onError = vi.fn();
  const explorer = createViewer(container, {
    client: createDataClient(workers.create, onError),
    createRenderer: renderers.create,
    onError,
    ...options,
  });
  const open = (reply: FinalReply) => {
    const result = explorer.open(FILE());
    workers.all.at(-1)!.reply(reply);
    return result;
  };
  return { workers: workers.all, renderers: renderers.all, onError, explorer, open };
}

const message = () => container.querySelector('[role="status"]')!.textContent;
const textsOf = ({ drawing }: FakeRenderer) => drawing!.flat().flatMap((step) => (step.op === 'text' ? step.text : []));
const surface = () => container.querySelector<HTMLElement>('[tabindex="0"]')!;
const zoomIn = () => {
  for (const type of ['keydown', 'keyup']) surface().dispatchEvent(new KeyboardEvent(type, { key: '+', code: 'Equal' }));
};

describe('opening', () => {
  it('shows progress, then the fitted graph', async () => {
    const { workers, renderers, explorer } = setUp();
    const result = explorer.open(FILE());
    expect(message()).toMatch(/^Starting… \d+\.\d s$/);
    workers[0]!.reply({ type: 'progress', step: 'parsing' });
    expect(message()).toMatch(/^Parsing… \d+\.\d s$/);
    workers[0]!.reply(readyReply(PAIR));
    expect(await result).toEqual({ status: 'ready', nodes: 2, edges: 1 });
    expect(message()).toBe('');
    nextFrame();
    expect(renderers[0]!.scene!.nodeCount).toBe(2);
    expect(renderers[0]!.views[0]).toEqual({ cx: 0, cy: 0, scale: 900 });
    // Any text would be in the drawing, but these nodes have no room for it.
    expect(renderers[0]!.labels).toEqual([]);
    expect(renderers[0]!.drawing!.flat().map(({ op }) => op)).toEqual([
      'fill', 'pen', 'oval', 'fill', 'pen', 'oval', 'pen', 'fill', 'curve', 'polygon',
    ]);
  });

  it.each([
    [0, 'None of the 10 nodes has a position'],
    [3, '7 of the 10 nodes have no position'],
  ])('explains what to do with %d of 10 positions', async (positioned, text) => {
    const { open, renderers } = setUp();
    expect(await open({ type: 'needs-layout', nodes: 10, positioned })).toEqual({
      status: 'needs-layout', nodes: 10, positioned,
    });
    expect(container.textContent).toContain(text);
    expect(container.textContent).toContain('Lay it out first');
    expect(renderers).toEqual([]);
  });

  it('shows a syntax error with its place, and its markup as text', async () => {
    const { open } = setUp();
    const reply = { type: 'error', message: `near ${MARKUP}`, line: 4, column: 7 } as const;
    expect(await open(reply)).toEqual({ status: 'error', message: `near ${MARKUP}`, line: 4, column: 7 });
    expect(message()).toBe(`Line 4, column 7: near ${MARKUP}`);
    expect(container.querySelector('b')).toBeNull();
  });

  it('passes a label with markup on as text, and adds no elements for it', async () => {
    const { open, renderers } = setUp();
    await open(readyReply(`graph { a [pos="0,0", label="${MARKUP.replaceAll('"', '\\"')}"] }`));
    nextFrame();
    expect(textsOf(renderers[0]!)).toEqual([MARKUP]);
    expect(container.querySelector('b')).toBeNull();
  });

  it('reports a graph that cannot be drawn', async () => {
    const { open, renderers, onError, workers } = setUp(() => Promise.reject(new Error('No WebGL2')));
    expect(await open(readyReply(PAIR))).toEqual({ status: 'error', message: 'No WebGL2' });
    expect(message()).toBe('No WebGL2');
    expect(workers[0]!.terminated).toBe(true);
    expect(renderers[0]!.destroy).toHaveBeenCalledTimes(1);
    expect(onError).not.toHaveBeenCalled();
  });

  it('replaces an earlier graph', async () => {
    const { open, renderers, workers } = setUp();
    await open(readyReply(PAIR));
    expect(workers[0]!.terminated).toBe(false);
    await open(readyReply('graph { z [pos="0,0"] }'));
    expect(workers.map(({ terminated }) => terminated)).toEqual([true, false]);
    expect(renderers.map(({ destroy }) => destroy.mock.calls.length)).toEqual([1, 0]);
    nextFrame();
    expect(textsOf(renderers[1]!)).toEqual(['z']);
  });
});

describe('laying out', () => {
  const NO_POSITIONS: FinalReply = { type: 'needs-layout', nodes: 2, positioned: 0 };
  const cancelButton = () => [...container.querySelectorAll('button')].find((button) => button.textContent === 'Cancel');

  /** Opens a graph without positions, and waits until its layout has started. */
  async function startLayout() {
    const all = setUp();
    let finish!: (bytes: ArrayBuffer) => void;
    let fail!: (error: Error) => void;
    const layout = vi.fn((_: AbortSignal) => new Promise<ArrayBuffer>((resolve, reject) => {
      [finish, fail] = [resolve, reject];
    }));
    const result = all.explorer.open(FILE(), { layout });
    all.workers[0]!.reply(NO_POSITIONS);
    await vi.waitFor(() => expect(layout).toHaveBeenCalledTimes(1));
    return { ...all, layout, result, finish, fail, signal: layout.mock.calls[0]![0] };
  }

  it('shows the time and Cancel, then opens what the layout gives', async () => {
    const { result, finish, workers, signal } = await startLayout();
    expect(message()).toMatch(/^Laying out… \d+\.\d sCancel$/);
    expect(workers[0]!.terminated).toBe(true);
    finish(FILE());
    await vi.waitFor(() => expect(workers).toHaveLength(2));
    workers[1]!.reply(readyReply(PAIR));
    expect(await result).toEqual({ status: 'ready', nodes: 2, edges: 1 });
    expect(message()).toBe('');
    expect(signal.aborted).toBe(false);
  });

  it('is not asked for when the file has positions', async () => {
    const { explorer, workers } = setUp();
    const layout = vi.fn();
    const result = explorer.open(FILE(), { layout });
    workers[0]!.reply(readyReply(PAIR));
    expect(await result).toMatchObject({ status: 'ready' });
    expect(layout).not.toHaveBeenCalled();
  });

  it('shows why it failed', async () => {
    const { result, fail } = await startLayout();
    fail(new Error('Ran out of memory'));
    expect(await result).toEqual({ status: 'error', message: 'Ran out of memory' });
    expect(message()).toBe('Ran out of memory');
  });

  it('is tried once, even if positions are still missing', async () => {
    const { result, finish, workers, layout } = await startLayout();
    finish(FILE());
    await vi.waitFor(() => expect(workers).toHaveLength(2));
    workers[1]!.reply(NO_POSITIONS);
    expect(await result).toEqual({ status: 'needs-layout', nodes: 2, positioned: 0 });
    expect(layout).toHaveBeenCalledTimes(1);
  });

  it('stops at once with Cancel, and says so', async () => {
    const { result, signal, finish, workers } = await startLayout();
    cancelButton()!.click();
    expect(signal.aborted).toBe(true);
    expect(await result).toEqual({ status: 'cancelled' });
    expect(message()).toBe('The layout was cancelled.');
    finish(FILE());
    await new Promise((resolve) => setTimeout(resolve));
    expect(workers).toHaveLength(1);
  });

  it('ends when another file is opened, or the viewer is disposed', async () => {
    const first = await startLayout();
    void first.explorer.open(FILE());
    expect(first.signal.aborted).toBe(true);
    expect(await first.result).toEqual({ status: 'cancelled' });
    expect(message()).toMatch(/^Starting/);
    first.explorer.dispose();
    const second = await startLayout();
    second.explorer.dispose();
    expect(second.signal.aborted).toBe(true);
    expect(await second.result).toEqual({ status: 'cancelled' });
  });
});

describe('stopping', () => {
  it('cancels while the worker is busy', async () => {
    const { workers, explorer } = setUp();
    const result = explorer.open(FILE());
    explorer.cancel();
    expect(await result).toEqual({ status: 'cancelled' });
    expect(workers[0]!.terminated).toBe(true);
    expect(message()).toBe('');
  });

  it('cancels while the graph is first being drawn', async () => {
    let finish!: () => void;
    const { open, explorer, renderers } = setUp(() => new Promise((resolve) => (finish = resolve)));
    const result = open(readyReply(PAIR));
    await vi.waitFor(() => expect(renderers).toHaveLength(1));
    explorer.cancel();
    expect(renderers[0]!.destroy).toHaveBeenCalledTimes(1);
    finish();
    expect(await result).toEqual({ status: 'cancelled' });
    expect(renderers[0]!.destroy).toHaveBeenCalledTimes(1);
    expect(message()).toBe('');
  });

  it('leaves an open graph alone when there is nothing to cancel', async () => {
    const { open, explorer, renderers } = setUp();
    await open(readyReply(PAIR));
    explorer.cancel();
    expect(renderers[0]!.destroy).not.toHaveBeenCalled();
  });

  it('lets a second open replace the first, whose late result changes nothing', async () => {
    const { workers, explorer } = setUp();
    const first = explorer.open(FILE());
    const second = explorer.open(FILE());
    workers[1]!.reply({ type: 'needs-layout', nodes: 2, positioned: 0 });
    expect(await first).toEqual({ status: 'cancelled' });
    expect(await second).toMatchObject({ status: 'needs-layout' });
    expect(container.textContent).toContain('None of the 2 nodes');
  });

  it('removes everything when disposed, and cancels an open in progress', async () => {
    const { workers, renderers, explorer, open } = setUp();
    await open(readyReply(PAIR));
    const element = surface();
    explorer.dispose();
    expect(renderers[0]!.destroy).toHaveBeenCalledTimes(1);
    expect(workers[0]!.terminated).toBe(true);
    expect(container.childElementCount).toBe(0);
    expect(canvas.observers.size).toBe(0);
    const drawn = renderers[0]!.views.length;
    element.dispatchEvent(new KeyboardEvent('keydown', { key: '+' }));
    nextFrame();
    expect(renderers[0]!.views).toHaveLength(drawn);
    expect(await explorer.open(FILE())).toEqual({ status: 'cancelled' });
    expect(workers).toHaveLength(1);

    const other = setUp();
    const opening = other.explorer.open(FILE());
    other.explorer.dispose();
    expect(await opening).toEqual({ status: 'cancelled' });
    expect(other.workers[0]!.terminated).toBe(true);
  });
});

/** Presses and lets go at a point, 1000 by 800. */
function clickAt(clientX: number, clientY: number): void {
  const element = surface();
  element.setPointerCapture = () => {};
  for (const type of ['pointerdown', 'pointerup']) {
    element.dispatchEvent(new PointerEvent(type, { pointerId: 1, clientX, clientY }));
  }
}

describe('selecting', () => {
  // Fitted, a is at 50, 400 and b at 950, 400.
  const [ON_A, ON_B, ON_EDGE, ON_NOTHING] = [[50, 400], [950, 402], [500, 401], [500, 100]] as const;
  const panel = () => container.querySelector<HTMLElement>('section[aria-label="Details"]')!;

  async function openPair(source = PAIR) {
    const all = setUp();
    await all.open(readyReply(source));
    const worker = all.workers[0]!;
    /** What the page asked its worker, oldest first. */
    const asked = () => worker.received.slice(1).map(({ message }) => message as { id: number; query: unknown });
    const answer = async (question: number, details: Details) => {
      await vi.waitFor(() => expect(asked().length).toBeGreaterThan(question));
      worker.reply({ type: 'answer', id: asked()[question]!.id, answer: details });
      await new Promise((resolve) => setTimeout(resolve));
    };
    return { ...all, asked, answer, selected: () => all.renderers[0]!.marks.selected };
  }

  it('selects a node, an edge or nothing with a click', async () => {
    const { selected, asked, answer } = await openPair();
    expect(panel().hidden).toBe(true);
    clickAt(...ON_B);
    expect(selected()).toEqual({ kind: 'node', index: 1 });
    await answer(0, { names: ['b'], attributes: [{ key: 'pos', value: '10,0', html: false }] });
    expect(panel().hidden).toBe(false);
    expect([...panel().querySelectorAll('h2, dt, dd')].map((part) => part.textContent)).toEqual(['b', 'pos', '10,0']);

    clickAt(...ON_EDGE);
    expect(selected()).toEqual({ kind: 'edge', index: 0 });
    await answer(1, { names: ['a', ''], attributes: [] });
    expect(panel().textContent).toBe('a → ""×No attributes');
    expect(asked().map(({ query }) => query)).toEqual([
      { type: 'details', kind: 'node', index: 1, nodes: [1] }, { type: 'details', kind: 'edge', index: 0, nodes: [0, 1] },
    ]);

    clickAt(...ON_NOTHING);
    expect(selected()).toBeUndefined();
    expect(panel().hidden).toBe(true);
  });

  it('moves the graph if the details would cover what was clicked', async () => {
    vi.spyOn(HTMLElement.prototype, 'offsetLeft', 'get').mockReturnValue(700);
    vi.spyOn(HTMLElement.prototype, 'offsetHeight', 'get').mockReturnValue(500);
    const { answer, renderers } = await openPair();
    clickAt(...ON_A);
    await answer(0, { names: ['a'], attributes: [] });
    nextFrame();
    expect(renderers[0]!.views.at(-1)!.cx).toBe(0);
    clickAt(...ON_B);
    await answer(1, { names: ['b'], attributes: [] });
    nextFrame();
    // From 950 to 660, at 900 pixels per unit.
    expect(renderers[0]!.views.at(-1)!.cx).toBeCloseTo(290 / 900, 10);
  });

  it('joins the ends of an undirected edge without an arrow', async () => {
    const { answer } = await openPair(PAIR.replace('digraph', 'graph').replace('->', '--'));
    clickAt(...ON_EDGE);
    await answer(0, { names: ['a', 'b'], attributes: [] });
    expect(panel().querySelector('h2')!.textContent).toBe('a — b');
  });

  it('shows HTML, scripts and links from the file as text', async () => {
    const { answer } = await openPair();
    clickAt(...ON_A);
    const attributes = [
      { key: '<img src=x>', value: '<script>alert(1)</script>', html: false },
      { key: 'label', value: MARKUP, html: true },
      { key: 'URL', value: 'https://example.com', html: false },
    ];
    await answer(0, { names: [MARKUP], attributes });
    expect(panel().querySelectorAll('b, img, script, a')).toHaveLength(0);
    expect([...panel().querySelectorAll('h2, dt, dd')].map((part) => part.textContent)).toEqual([
      MARKUP, '<img src=x>', '<script>alert(1)</script>', 'label (HTML)', MARKUP, 'URL', 'https://example.com',
    ]);
  });

  it('ignores details that arrive after the selection changed', async () => {
    const { answer } = await openPair();
    clickAt(...ON_A);
    clickAt(...ON_NOTHING);
    await answer(0, { names: ['a'], attributes: [] });
    expect(panel().hidden).toBe(true);
    clickAt(...ON_A);
    clickAt(...ON_B);
    await answer(2, { names: ['b'], attributes: [] });
    await answer(1, { names: ['a'], attributes: [] });
    expect(panel().querySelector('h2')!.textContent).toBe('b');
  });

  it.each([
    ['its button', () => panel().querySelector('button')!.click()],
    ['Escape', () => panel().dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }))],
  ])('closes the details with %s, and returns to the graph', async (_, close) => {
    document.body.append(container);
    const { answer, selected } = await openPair();
    clickAt(...ON_A);
    await answer(0, { names: ['a'], attributes: [] });
    panel().focus();
    panel().dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowDown' }));
    expect(panel().hidden).toBe(false);
    close();
    expect([panel().hidden, selected()]).toEqual([true, undefined]);
    expect(document.activeElement).toBe(surface());
    container.remove();
  });

  it('clears the selection when a file is opened again', async () => {
    const { answer, open, renderers } = await openPair();
    clickAt(...ON_A);
    await answer(0, { names: ['a'], attributes: [] });
    await open(readyReply(PAIR));
    expect(container.querySelectorAll('section[aria-label="Details"]')).toHaveLength(1);
    expect([panel().hidden, renderers[1]!.marks.selected]).toEqual([true, undefined]);
  });
});

describe('searching', () => {
  it('jumps to a match, and searches again when the file is reopened', async () => {
    Element.prototype.scrollIntoView = () => {};
    const { open, renderers, workers } = setUp();
    const answerSearch = async (nodes: number[], names: string[]) => {
      const worker = workers.at(-1)!;
      const last = () => worker.received.at(-1)!.message as { id: number; query?: { type: string; text: string } };
      await vi.waitFor(() => expect(last().query).toEqual({ type: 'search', text: 'b' }));
      worker.reply({ type: 'answer', id: last().id, answer: { nodes: Uint32Array.from(nodes), names } });
      await new Promise((resolve) => setTimeout(resolve));
    };
    await open(readyReply(PAIR));
    surface().dispatchEvent(new KeyboardEvent('keydown', { key: '/', bubbles: true }));
    const input = container.querySelector('input')!;
    input.value = 'b';
    input.dispatchEvent(new InputEvent('input'));
    await answerSearch([1], ['b']);
    expect(renderers[0]!.marks).toEqual({ matches: Uint32Array.of(1) });
    input.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter' }));
    await vi.waitFor(() => expect(renderers[0]!.marks.selected).toEqual({ kind: 'node', index: 1 }));
    nextFrame();
    expect(renderers[0]!.views.at(-1)).toMatchObject({ cx: 0.5, cy: 0 });

    await open(readyReply('graph { x [pos="0,0"]; y [pos="1,1"]; b [pos="2,2"] }'));
    await answerSearch([2], ['b']);
    expect(renderers[1]!.marks).toEqual({ matches: Uint32Array.of(2) });
  });
});

describe('the on-screen controls', () => {
  const controls = () => container.querySelector<HTMLElement>('[role="group"]');
  const button = (name: string) => controls()!.querySelector<HTMLElement>(`[aria-label^="${name}"]`)!;

  it('move the open graph, and are gone when it closes', async () => {
    const { open, renderers } = setUp();
    expect(controls()).toBeNull();
    await open(readyReply(PAIR));
    button('Zoom in').click();
    finishMoving();
    expect(renderers[0]!.views.at(-1)!.scale).toBeCloseTo(900 * 1.25, 6);
    button('Show the whole graph').click();
    nextFrame();
    expect(renderers[0]!.views.at(-1)!.scale).toBe(900);
    await open({ type: 'error', message: 'broken' });
    expect(controls()).toBeNull();
  });

  it('stay where the user put them for the next graph, and tell the host', async () => {
    const onControlsMoved = vi.fn();
    const { open } = setUp(undefined, { controlsCorner: 'top-left', onControlsMoved });
    await open(readyReply(PAIR));
    expect(controls()!.style.top).toBe('8px');
    button('Move these controls').click();
    expect(onControlsMoved.mock.calls).toEqual([['top-right']]);
    await open(readyReply(PAIR));
    expect([controls()!.style.top, controls()!.style.right]).toEqual(['8px', '8px']);
  });

  it('can be left out', async () => {
    const { open } = setUp(undefined, { controls: false });
    await open(readyReply(PAIR));
    expect(controls()).toBeNull();
  });
});

describe('looking around', () => {
  it('draws once per frame, however many events arrive', async () => {
    const { open, renderers } = setUp();
    await open(readyReply(PAIR));
    nextFrame();
    const before = renderers[0]!.views.length;
    for (let i = 0; i < 2; i++) {
      surface().dispatchEvent(new WheelEvent('wheel', { deltaY: -100, clientX: 500, clientY: 400 }));
    }
    expect(renderers[0]!.views).toHaveLength(before);
    nextFrame();
    expect(renderers[0]!.views).toHaveLength(before + 1);
    expect(renderers[0]!.views.at(-1)!.scale).toBeGreaterThan(900);
  });

  it('moves with a drag, and returns to the whole graph with 0', async () => {
    const { open, renderers } = setUp();
    await open(readyReply(PAIR));
    const element = surface();
    element.setPointerCapture = () => {};
    element.dispatchEvent(new PointerEvent('pointerdown', { pointerId: 1, clientX: 0, clientY: 0 }));
    element.dispatchEvent(new PointerEvent('pointermove', { pointerId: 1, clientX: 90, clientY: 0 }));
    nextFrame();
    expect(renderers[0]!.views.at(-1)!.cx).toBeCloseTo(-0.1, 10);
    element.dispatchEvent(new KeyboardEvent('keydown', { key: '0' }));
    nextFrame();
    expect(renderers[0]!.views.at(-1)).toEqual({ cx: 0, cy: 0, scale: 900 });
  });

  it('fits again when resized, unless the user has moved', async () => {
    const { open, renderers } = setUp();
    await open(readyReply(PAIR));
    setSize(surface(), 500, 800);
    canvas.resize();
    nextFrame();
    expect(renderers[0]!.views.at(-1)!.scale).toBe(450);
    zoomIn();
    finishMoving();
    setSize(surface(), 1000, 800);
    canvas.resize();
    nextFrame();
    expect(renderers[0]!.views.at(-1)!.scale).toBeCloseTo(450 * 1.25, 6);
  });
});

it('reports a rendering failure after opening, and says so on screen', async () => {
  const { open, renderers, onError } = setUp();
  await open(readyReply(PAIR));
  const failure = new Error('The context could not be rebuilt');
  renderers[0]!.fail(failure);
  expect(onError.mock.calls).toEqual([[failure]]);
  expect(message()).toBe('The context could not be rebuilt');
});

it('asks the host for a data worker', async () => {
  const workers = fakeWorkers();
  const createWorker = vi.fn(workers.create);
  const explorer = createExplorer(container, { createWorker });
  const result = explorer.open(FILE());
  expect(createWorker.mock.calls).toEqual([['data']]);
  explorer.dispose();
  expect(await result).toEqual({ status: 'cancelled' });
});

it.each([
  [true, 'manipulation'],
  [false, 'none'],
])('with clickToActivate %s, touch-action starts as %s', (clickToActivate, touchAction) => {
  const explorer = createExplorer(container, { createWorker: fakeWorkers().create, clickToActivate });
  expect(surface().style.touchAction).toBe(touchAction);
  explorer.dispose();
});
