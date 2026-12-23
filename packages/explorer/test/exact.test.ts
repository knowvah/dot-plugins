import { describe, expect, it, vi } from 'vitest';
import type { Drawings, DrawingsQuery } from '../src/data/protocol.js';
import { buildEdgeIndex, buildNodeIndex, openIndex } from '../src/data/spatial.js';
import type { Size, View } from '../src/logic/camera.js';
import { createExact, MAX_EXACT, MAX_KEPT } from '../src/view/exact.js';
import type { Drawing } from '../src/logic/xdot.js';
import { generateMesh } from './helpers/generate.js';
import { fitScene, sceneOf } from './helpers/scenes.js';

const SIZE: Size = { width: 1000, height: 800 };

/** Every item's steps are one text with its number, padded with spaces to `length`. Answers when told to. */
function setUp(graph: string, length = 0) {
  const scene = sceneOf(graph);
  const asked: { nodes: number[]; edges: number[] }[] = [];
  const answers: (() => void)[] = [];
  const steps = (kind: string) => (index: number) => [`T 0 0 0 0 ${`${kind}${index}`.length} -${kind}${index} `.padEnd(length)];
  const drawings = ({ nodes, edges }: Omit<DrawingsQuery, 'type'>) => {
    asked.push({ nodes: [...nodes], edges: [...edges] });
    return new Promise<Drawings | undefined>((resolve) => {
      answers.push(() => resolve({ nodes: [...nodes].map(steps('n')), edges: [...edges].map(steps('e')) }));
    });
  };
  const onArrived = vi.fn();
  const source = { scene, nodes: openIndex(buildNodeIndex(scene)), edges: openIndex(buildEdgeIndex(scene)) };
  const exact = createExact({ source, client: { drawings }, onArrived });
  const answer = async () => {
    answers.shift()!();
    await vi.waitFor(() => expect(onArrived).toHaveBeenCalled());
    onArrived.mockClear();
  };
  return { scene, exact, asked, answer, onArrived, fitted: fitScene(scene, SIZE) };
}
const texts = (drawing: Drawing | undefined) => drawing?.flat().map((step) => (step.op === 'text' ? step.text : step.op));
/** Shows 100 by 80 points around a node. */
const closeTo = ({ positions, geometry }: ReturnType<typeof sceneOf>, node: number): View =>
  ({ cx: positions[node * 2]!, cy: positions[node * 2 + 1]!, scale: 10 / geometry.frame.unit });

const LINE = `digraph { node [width=0.1, height=0.1, _draw_=" "]; a [pos="0,0"]; b [pos="100,0"]; c [pos="5000,0"]; a -> b; b -> c }`;

describe('a file with drawing steps', () => {
  it('asks once, and then draws in the order of the preview', async () => {
    const { exact, asked, answer, fitted } = setUp(LINE);
    expect(exact.drawingOf(fitted, SIZE)).toBeUndefined();
    expect(exact.drawingOf(fitted, SIZE)).toBeUndefined();
    expect(asked).toEqual([{ nodes: [0, 1, 2], edges: [0, 1] }]);
    await answer();
    expect(texts(exact.drawingOf(fitted, SIZE))).toEqual(['n0', 'n1', 'e0', 'n2', 'e1']);
    expect(asked).toHaveLength(1);
  });

  it('can have the first view ready before anything is drawn', async () => {
    const { exact, answer, fitted } = setUp(LINE);
    const ready = exact.prepare(fitted, SIZE);
    await answer();
    await ready;
    expect(exact.drawingOf(fitted, SIZE)).toHaveLength(5);
  });

  it('draws what is in view, and fetches what is near it', async () => {
    const { scene, exact, asked, answer } = setUp(LINE);
    const view = closeTo(scene, 0);
    // 100 points away is outside the view, and within the 40 points around it only for the edge.
    exact.drawingOf(view, SIZE);
    await answer();
    expect(asked).toEqual([{ nodes: [0], edges: [0] }]);
    const between = { ...view, cx: view.cx + 40 * scene.geometry.frame.unit };
    expect(texts(exact.drawingOf(between, SIZE))).toEqual(['n0', 'e0']);
    // Drawn without waiting, while the rest is on its way.
    expect(asked[1]).toEqual({ nodes: [1], edges: [1] });
  });

  it('stops quietly when the file is closed', async () => {
    const scene = sceneOf(LINE);
    const source = { scene, nodes: openIndex(buildNodeIndex(scene)), edges: openIndex(buildEdgeIndex(scene)) };
    const onArrived = vi.fn();
    const exact = createExact({ source, client: { drawings: async () => undefined }, onArrived });
    await exact.prepare(fitScene(scene, SIZE), SIZE);
    expect(onArrived).not.toHaveBeenCalled();
    expect(exact.drawingOf(fitScene(scene, SIZE), SIZE)).toBeUndefined();
  });

  it('forgets the oldest steps once there are too many, but never those in view', async () => {
    const { scene, exact, asked, answer } = setUp(LINE, MAX_KEPT * 0.6);
    const [first, last] = [closeTo(scene, 0), closeTo(scene, 2)];
    exact.drawingOf(first, SIZE);
    await answer();
    expect(texts(exact.drawingOf(first, SIZE))).toEqual(['n0', 'e0']);
    exact.drawingOf(last, SIZE);
    await answer();
    expect(texts(exact.drawingOf(last, SIZE))).toEqual(['n2', 'e1']);
    exact.drawingOf(first, SIZE);
    expect(asked.map(({ nodes }) => nodes)).toEqual([[0], [2], [0]]);
  });
});

describe('a file without', () => {
  it('is drawn at once, without asking', async () => {
    const { exact, asked, fitted } = setUp('digraph { a [pos="0,0"]; b [pos="500,0"]; a -> b }');
    await exact.prepare(fitted, SIZE);
    expect(exact.drawingOf(fitted, SIZE)!.map((steps) => steps.filter(({ op }) => op !== 'pen' && op !== 'fill').map(({ op }) => op)))
      .toEqual([['oval', 'font', 'text'], ['oval', 'font', 'text'], ['curve', 'polygon']]);
    expect(asked).toEqual([]);
  });
});

it('leaves a crowd to the graphics card', () => {
  const { scene, exact, fitted } = setUp(generateMesh(MAX_EXACT, 1));
  expect(exact.drawingOf(fitted, SIZE)).toBeUndefined();
  expect(exact.drawingOf({ ...fitted, scale: fitted.scale * 20 }, SIZE)!.length).toBeLessThan(scene.nodeCount / 10);
  // Few enough nodes, but not together with their edges.
  const star = `graph { a [pos="0,0"]; b [pos="500,0"]; ${'a -- b; '.repeat(MAX_EXACT)} }`;
  const crowd = setUp(star);
  expect(crowd.exact.drawingOf(crowd.fitted, SIZE)).toBeUndefined();
});
