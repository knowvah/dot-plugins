import { describe, expect, it } from 'vitest';
import type { SceneData } from '../src/data/extract.js';
import { buildNodeIndex, openIndex } from '../src/data/spatial.js';
import type { Size, View } from '../src/logic/camera.js';
import { createLabelPlacer, MAX_NODES_LABELLED, type PlacedLabel, READABLE } from '../src/logic/labels.js';
import { type Marks, NO_MARKS, rankNodes } from '../src/logic/marks.js';
import { LABEL_HEIGHT, SELECTED_GAP } from '../src/logic/sizes.js';
import { generateMesh, generateTree } from './helpers/generate.js';
import { growsLinearly } from './helpers/scaling.js';
import { fitScene, sceneOf } from './helpers/scenes.js';

const SIZE: Size = { width: 1000, height: 800 };
const CHARACTER_WIDTH = 6;
const measure = (text: string) => text.length * CHARACTER_WIDTH;

function placerFor(scene: SceneData, marks = NO_MARKS) {
  const place = createLabelPlacer({ scene, index: openIndex(buildNodeIndex(scene)), measure });
  const ranks = rankNodes(scene, marks);
  return (view: View, size: Size, isDrawn = false) => place(view, size, { ranks, isDrawn });
}
/** Fitted, but on a screen large enough for text to be readable. */
function placeFitted(scene: SceneData, marks?: Marks): PlacedLabel[] {
  const { scale, ...middle } = fitScene(scene, SIZE);
  const enough = Math.max(1, READABLE / (scale * scene.geometry.frame.unit));
  const size = { width: SIZE.width * enough, height: SIZE.height * enough };
  return placerFor(scene, marks)({ ...middle, scale: scale * enough }, size);
}
const texts = (labels: PlacedLabel[]) => labels.map(({ text }) => text);

function overlap(a: PlacedLabel, b: PlacedLabel): boolean {
  return (
    a.x < b.x + measure(b.text) && b.x < a.x + measure(a.text) && Math.abs(a.y - b.y) < LABEL_HEIGHT
  );
}

describe('placement', () => {
  it('never overlaps labels in a dense view', () => {
    const labels = placeFitted(sceneOf(generateTree(MAX_NODES_LABELLED, 2)));
    expect(labels.length).toBeGreaterThan(50);
    expect(labels.length).toBeLessThan(MAX_NODES_LABELLED);
    const clashes = labels.flatMap((a, i) => labels.slice(i + 1).filter((b) => overlap(a, b)));
    expect(clashes).toEqual([]);
  });

  it('puts a label to the right of its node, level with it', () => {
    const [label] = placeFitted(sceneOf('graph { a [pos="0,0"] }'));
    expect(label!.text).toBe('a');
    // Half of the default width of 54 points, at the largest scale used to fit, and a gap.
    expect(label!.x).toBeCloseTo(500 + 27 * 4 + 3, 3);
    expect(label!.y).toBe(400);
  });

  it('moves the label of a selected node clear of its ring', () => {
    const scene = sceneOf('graph { a [pos="0,0"] }');
    const [usual] = placeFitted(scene);
    const [selected] = placeFitted(scene, { ...NO_MARKS, selected: { kind: 'node', index: 0 } });
    expect(selected!.x - usual!.x).toBeCloseTo(SELECTED_GAP, 6);
  });

  it('prefers the node with more edges, then the earlier node', () => {
    const near = 'a [pos="0,0"]; b [pos="0.1,0"]; far1 [pos="500,0"]; far2 [pos="0,500"]';
    expect(texts(placeFitted(sceneOf(`graph { ${near}; b -- far1; b -- far2 }`)))).toEqual(['b', 'far1', 'far2']);
    expect(texts(placeFitted(sceneOf(`graph { ${near} }`)))).toEqual(['a', 'far1', 'far2']);
  });

  it('skips empty labels, which then block nothing', () => {
    const scene = sceneOf('graph { a [pos="0,0", label=""]; b [pos="0.1,0"]; c [pos="500,0"]; a -- c }');
    expect(texts(placeFitted(scene))).toEqual(['c', 'b']);
  });

  it('handles a label longer than the screen', () => {
    const long = 'x'.repeat(5_000);
    const scene = sceneOf(`graph { a [pos="0,0", label="${long}"]; b [pos="0,500"]; a -- b }`);
    expect(texts(placeFitted(scene))).toEqual([long, 'b']);
  });
});

describe('when to label', () => {
  it('labels nothing when more nodes than the limit are on screen', () => {
    expect(placeFitted(sceneOf(generateMesh(MAX_NODES_LABELLED + 1, 1)))).toEqual([]);
  });

  it('labels only nodes on screen when zoomed in', () => {
    const scene = sceneOf(generateMesh(4_000, 1));
    const place = placerFor(scene);
    const fitted = fitScene(scene, SIZE);
    const zoomedIn: View = { ...fitted, scale: fitted.scale * 10 };
    const labels = place(zoomedIn, SIZE);
    expect(place(fitted, SIZE)).toEqual([]);
    expect(labels.length).toBeGreaterThan(5);
    expect(labels.length).toBeLessThan(100);
    expect(labels.every(({ y }) => y >= 0 && y <= SIZE.height)).toBe(true);
  });

  it('leaves it to the drawing if there is one and its text can be read', () => {
    const scene = sceneOf('graph { a [pos="0,0"]; b [pos="1000,0"]; c [pos="0,1000"] }');
    const place = placerFor(scene, { matches: Uint32Array.of(1) });
    const { unit } = scene.geometry.frame;
    const readable: View = { cx: 0, cy: 0, scale: (READABLE * 1.01) / unit };
    const small: View = { cx: 0, cy: 0, scale: (READABLE * 0.99) / unit };
    expect(texts(place(readable, SIZE)).sort()).toEqual(['a', 'b', 'c']);
    expect(place(readable, SIZE, true)).toEqual([]);
    // Then only what stands out gets a label, whether it is drawn or not.
    expect(texts(place(small, SIZE, true))).toEqual(['b']);
    expect(texts(place(small, SIZE))).toEqual(['b']);
  });

  it('gives the same labels for the same view', () => {
    const scene = sceneOf(generateTree(500, 3));
    expect(placeFitted(scene)).toEqual(placeFitted(scene));
    const place = placerFor(scene);
    const view = fitScene(scene, SIZE);
    expect(place(view, SIZE)).toEqual(place(view, SIZE));
  });

  it('labels the selected node first, then matches, then the rest', () => {
    const near = 'a [pos="0,0"]; b [pos="0.1,0"]; c [pos="0.2,0"]; far [pos="500,500"]; far -- a; far -- a';
    const scene = sceneOf(`graph { ${near} }`);
    const matches = Uint32Array.of(1, 2);
    expect(texts(placeFitted(scene))).toEqual(['a', 'far']);
    expect(texts(placeFitted(scene, { matches }))).toEqual(['b', 'far']);
    expect(texts(placeFitted(scene, { matches, selected: { kind: 'node', index: 2 } }))).toEqual(['c', 'far']);
  });

  it('labels only what stands out in a crowd, and only the selection if too much does', () => {
    const scene = sceneOf(generateMesh(MAX_NODES_LABELLED + 50, 1));
    const selected = { kind: 'node', index: 7 } as const;
    const name = scene.labels.text.slice(scene.labels.offsets[7], scene.labels.offsets[8]);
    expect(placeFitted(scene, { matches: Uint32Array.of(3), selected })).toHaveLength(2);
    const matches = Uint32Array.from({ length: scene.nodeCount }, (_, i) => i);
    expect(texts(placeFitted(scene, { matches, selected }))).toEqual([name]);
  });

  it('has nothing to label in an empty graph', () => {
    expect(placeFitted(sceneOf('graph {}'))).toEqual([]);
  });
});

it('takes time in proportion to the nodes on screen', () => {
  const prepare = (nodes: number) => {
    const scene = sceneOf(generateMesh(nodes, 1));
    const place = placerFor(scene);
    const view = fitScene(scene, SIZE);
    return () => {
      for (let i = 0; i < 5; i++) place(view, SIZE);
    };
  };
  expect(growsLinearly(MAX_NODES_LABELLED / 4, prepare)).toBe(true);
});
