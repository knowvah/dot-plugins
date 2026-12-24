import { describe, expect, it, vi } from 'vitest';
import { type CreateFisheye, createFocus, type FocusedGraph, focusSource } from '../src/data/focus.js';
import { ARROW_AT } from '../src/logic/arrow.js';
import { fakeFisheye } from './helpers/fake-fisheye.js';
import { sceneOf } from './helpers/scenes.js';

/** A chain of nodes, one inch wide and half an inch high. */
const chain = (count: number, attributes = (i: number) => `pos="${i * 100},0"`) => sceneOf(
  `graph { node [width=1, height=0.5]; ${Array.from({ length: count }, (_, i) => `n${i} [${attributes(i)}];${i > 0 ? ` n${i - 1} -- n${i};` : ''}`).join(' ')} }`);
const focusOn = (scene: ReturnType<typeof sceneOf>) => createFocus(focusSource(scene), fakeFisheye);
const point = (positions: Float32Array, i: number) => [positions[i * 2]!, positions[i * 2 + 1]!];
const pairs = (edges: Uint32Array) => Array.from({ length: edges.length / 2 }, (_, i) => [edges[i * 2], edges[i * 2 + 1]]);

describe('the graph around a node', () => {
  const scene = chain(12);
  const { dots: focused, bounds, moving, origin } = focusOn(scene)(1);

  it('keeps nodes near the focus and merges the rest', () => {
    expect([...focused.counts]).toEqual([1, 1, 1, 1, 4, 4]);
    expect([...focused.nodes]).toEqual([0, 1, 2, 3, 4, 8]);
    expect([...focused.dotOf]).toEqual([0, 1, 2, 3, 4, 4, 4, 4, 5, 5, 5, 5]);
    expect(pairs(focused.edges)).toEqual([[0, 1], [1, 2], [2, 3], [3, 4], [4, 5]]);
  });

  it('puts the focus at 0,0, with room for nodes of their own size', () => {
    expect(point(focused.positions, 1)).toEqual([0, 0]);
    const { sizes, frame: { unit } } = scene.geometry;
    expect([...focused.sizes.subarray(0, 2)]).toEqual([...sizes.subarray(0, 2)]);
    // Each gets four times its own area: the root of 72 by 36 points, times two.
    expect(focused.positions[4]! / unit).toBeCloseTo(2 * Math.sqrt(72 * 36) * (6 / 5), 1);
  });

  it('gives bounds that include the size of the outer dots', () => {
    const last = focused.counts.length - 1;
    expect(bounds.maxX).toBeCloseTo(focused.positions[last * 2]! + focused.sizes[last * 2]! / 2);
    expect(bounds.minX).toBeCloseTo(focused.positions[0]! - focused.sizes[0]! / 2);
  });

  it('starts each dot in the middle of its nodes in the file', () => {
    expect([origin.x, origin.y]).toEqual(point(scene.positions, 1));
    expect(point(moving.positions, 1)).toEqual([0, 0]);
    const middle = [4, 5, 6, 7].reduce((sum, node) => sum + scene.positions[node * 2]!, 0) / 4;
    expect(moving.positions[8]).toBeCloseTo(middle - origin.x);
    expect(moving.ends).toEqual(focused.positions);
    expect(moving.edges).toEqual(focused.edges);
  });
});

it('makes a dot larger the more it holds, by area', () => {
  const { counts, sizes } = focusOn(chain(14))(1).dots;
  expect([...counts]).toEqual([1, 1, 1, 1, 4, 4, 2]);
  expect(sizes[8]! ** 2 / sizes[12]! ** 2).toBeCloseTo(2);
  expect(sizes[8]).toBe(sizes[9]);
});

describe('moving to another focus', () => {
  const focus = focusOn(chain(12));
  const before = focus(1).dots;
  const { moving, origin, dots: after } = focus(10, 1);

  it('moves sets of nodes that are together before and after', () => {
    // 0 to 3 merge, 4 to 7 stay merged, and 8 to 11 split.
    expect([...moving.nodes]).toEqual([0, 1, 2, 3, 4, 8, 9, 10, 11]);
    expect([...moving.counts]).toEqual([1, 1, 1, 1, 4, 1, 1, 1, 1]);
    expect(moving.counts.reduce((a, b) => a + b)).toBe(12);
  });

  it('starts split dots in one place and ends merged ones in one', () => {
    for (const i of [6, 7, 8]) expect(point(moving.positions, i)).toEqual(point(moving.positions, 5));
    for (const i of [1, 2, 3]) expect(point(moving.ends, i)).toEqual(point(moving.ends, 0));
    expect(point(moving.ends, 7)).toEqual([0, 0]);
    expect(point(after.positions, after.dotOf[10]!)).toEqual([0, 0]);
  });

  it('starts from what was shown, moved so that the new focus is at 0,0', () => {
    const from = point(before.positions, before.dotOf[10]!);
    expect([origin.x, origin.y]).toEqual(from);
    expect(moving.positions[0]).toBeCloseTo(before.positions[0]! - from[0]!);
  });

  it('changes the size of merged dots, but never of a node', () => {
    const own = [...before.sizes.subarray(0, 2)];
    for (const sizes of [moving.sizes, moving.endSizes]) expect([...sizes.subarray(0, 2)]).toEqual(own);
    expect(moving.sizes[8]).toBe(before.sizes[before.dotOf[4]! * 2]);
    expect(moving.endSizes[8]).toBe(after.sizes[after.dotOf[4]! * 2]);
  });

  it('knows the piece of every node', () => {
    expect([...moving.dotOf]).toEqual([0, 1, 2, 3, 4, 4, 4, 4, 5, 6, 7, 8]);
  });

  it('joins the pieces with every edge once', () => {
    expect(pairs(moving.edges)).toEqual([[0, 1], [1, 2], [2, 3], [3, 4], [4, 5], [5, 6], [6, 7], [7, 8]]);
  });
});

describe('the arrows between nodes', () => {
  /** n0 to n11 in a row, with these edges. */
  const row = (kind: string, edges: string) => sceneOf(
    `${kind} { node [width=1, height=0.5]; ${Array.from({ length: 12 }, (_, i) => `n${i} [pos="${i * 100},0"];`).join(' ')} ${edges} }`);
  const EDGES = 'n0 -> n1; n2 -> n1; n2 -> n3; n3 -> n2; n3 -> n4; n4 -> n8';

  it('point the way the edges go, or both ways, and never at or from a merged dot', () => {
    const { dots, moving } = focusOn(row('digraph', EDGES))(1);
    expect(pairs(dots.edges)).toEqual([[0, 1], [1, 2], [2, 3], [3, 4], [4, 5]]);
    expect([...dots.arrows]).toEqual([ARROW_AT.end, ARROW_AT.start, ARROW_AT.start | ARROW_AT.end, 0, 0]);
    expect(moving.arrows).toEqual(dots.arrows);
  });

  it('do not depend on the order in which the fisheye gives the two dots', () => {
    const swapped: CreateFisheye = (graph) => ({
      focus(node, size) {
        const view = fakeFisheye(graph).focus(node, size);
        return { ...view, edges: Uint32Array.from(view.edges, (_, i) => view.edges[i ^ 1]!) };
      },
    });
    const { dots } = createFocus(focusSource(row('digraph', EDGES)), swapped)(1);
    expect([...dots.arrows]).toEqual([ARROW_AT.start, ARROW_AT.end, ARROW_AT.start | ARROW_AT.end, 0, 0]);
  });

  it('stay on the way to another focus', () => {
    const { moving } = focusOn(row('digraph', 'n1 -> n0; n4 -> n8; n9 -> n8; n10 -> n11'))(10, 1);
    expect(pairs(moving.edges)).toEqual([[0, 1], [4, 5], [5, 6], [7, 8]]);
    expect([...moving.arrows]).toEqual([ARROW_AT.start, 0, ARROW_AT.start, ARROW_AT.end]);
  });

  it('are missing in an undirected graph', () => {
    expect([...focusOn(row('graph', EDGES.replaceAll('->', '--')))(1).dots.arrows]).toEqual([0, 0, 0, 0, 0]);
  });
});

it('prepares once, and only when asked', () => {
  const create = vi.fn(fakeFisheye);
  const focus = createFocus(focusSource(chain(12)), create);
  expect(create).not.toHaveBeenCalled();
  const first = focus(1);
  for (const [node, from] of [[5, 1], [9, 5], [1, 9]] as const) focus(node, from);
  expect(create).toHaveBeenCalledTimes(1);
  // Also if what is shown has been forgotten, because the page skipped an answer.
  expect(focus(5, 9).origin).toEqual(createFocus(focusSource(chain(12)), fakeFisheye)(5, 9).origin);
  expect(focus(1)).toEqual(first);
});

it.each<[string, ReturnType<typeof sceneOf>]>([
  ['one node', chain(1)],
  ['no edges', sceneOf('graph { a [pos="0,0"]; b [pos="9,9"] }')],
  ['every node in one place', chain(6, () => 'pos="5,5"')],
  ['nodes without a size', chain(6, (i) => `pos="${i},0", width=0, height=0`)],
])('gives finite numbers for a graph with %s', (_, scene) => {
  const { dots: { positions, sizes }, bounds, moving }: FocusedGraph = focusOn(scene)(0);
  for (const values of [positions, sizes, Object.values(bounds), moving.positions, moving.ends, moving.sizes, moving.endSizes]) {
    expect([...values].filter((value) => !Number.isFinite(value))).toEqual([]);
  }
});

it('keeps its own copy, because the scene is given away', () => {
  const scene = chain(3);
  const { positions, edges, sizes } = focusSource(scene);
  expect([positions, edges, sizes]).toEqual([scene.positions, scene.edges, scene.geometry.sizes]);
  expect(new Set([positions.buffer, scene.positions.buffer, edges.buffer, scene.edges.buffer, sizes.buffer, scene.geometry.sizes.buffer]).size).toBe(6);
});

it('shows a node on its way between two merged dots as merged', () => {
  /** The two foci pair the nodes differently: 1 and 2 together, then 2 and 3. */
  const pairUp: CreateFisheye = () => ({
    focus: (node) => ({
      ids: Uint32Array.of(0, 1, 2), counts: Uint32Array.of(1, 2, 1), edges: new Uint32Array(), positions: Float32Array.of(0, 0, 1, 0, 2, 1),
      ...(node === 0
        ? { itemOf: Uint32Array.of(0, 1, 1, 2), representatives: Uint32Array.of(0, 1, 3) }
        : { itemOf: Uint32Array.of(0, 2, 1, 1), representatives: Uint32Array.of(0, 2, 1) }),
    }),
  });
  const triples: CreateFisheye = (graph) => ({ focus: (node, size) => ({ ...pairUp(graph).focus(node, size), counts: Uint32Array.of(1, 2, 2) }) });
  expect([...createFocus(focusSource(chain(4)), pairUp)(1, 0).moving.counts]).toEqual([1, 1, 2, 1]);
  expect([...createFocus(focusSource(chain(4)), triples)(1, 0).moving.counts]).toEqual([1, 2, 2, 2]);
});
