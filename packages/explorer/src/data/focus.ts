import { ARROW_AT } from '../logic/arrow.js';
import type { Bounds, Point } from '../logic/camera.js';
import type { SceneData } from './extract.js';

/** Some nodes merged into items, as dot-engine's fisheye gives them. */
export interface FisheyeView {
  ids: Uint32Array;
  /** x, y per item. */
  positions: Float32Array;
  /** Nodes in each item. */
  counts: Uint32Array;
  /** One node of each item. */
  representatives: Uint32Array;
  /** For every node, the place of its item. */
  itemOf: Uint32Array;
  /** Places of two items per edge. Each pair once, and none to itself. */
  edges: Uint32Array;
}
export interface Fisheye {
  focus(node: number, size: { width: number; height: number }): FisheyeView;
}
export type CreateFisheye = (graph: { positions: Float32Array; edges: Uint32Array }) => Fisheye;

/** Dots to draw: single nodes, or several in one place. The node that has the focus is at 0,0. */
export interface Dots {
  /** x, y per dot. */
  positions: Float32Array;
  /** Width and height per dot: the node's own, or those of a circle that grows with the count. */
  sizes: Float32Array;
  /** 1 for a node that looks like itself. */
  counts: Uint32Array;
  /** The node, or one of those merged. */
  nodes: Uint32Array;
  /** Two dots per edge. */
  edges: Uint32Array;
  /** Which ends of each edge have an arrowhead, as in `ARROW_AT`. */
  arrows: Uint8Array;
  /** For every node, its dot. */
  dotOf: Uint32Array;
}

/** Dots on their way. Those that merge end in one place, and those that split start in one. */
export interface MovingDots extends Dots {
  /** Where `positions` and `sizes` lead to. */
  ends: Float32Array;
  endSizes: Float32Array;
}

/** What the graph looks like around one node, and how to get there. */
export interface FocusedGraph {
  dots: Dots;
  bounds: Bounds;
  /** From what was shown before to `dots`. */
  moving: MovingDots;
  /** Where the node with the new focus was in what was shown before. */
  origin: Point;
}

/** What the worker keeps of a scene, because the scene itself goes to the page. */
export type FocusSource = Pick<SceneData, 'positions' | 'edges' | 'directed'> & { sizes: Float32Array; bounds: Bounds };

/** Empty space around the nodes near the focus: each gets this many times its own area. */
const ROOM = 4;
/** The largest and smallest dot, as a part of the usual distance between two dots. */
const [LARGEST, SMALLEST] = [0.9, 0.2];

type Placed = FisheyeView & { sizes: Float32Array };

const pointAt = (positions: Float32Array, place: number): Point => ({ x: positions[place * 2]!, y: positions[place * 2 + 1]! });

export const focusSource = ({ positions, edges, directed, geometry: { sizes, bounds } }: SceneData): FocusSource =>
  ({ positions: positions.slice(), edges: edges.slice(), directed, sizes: sizes.slice(), bounds });

function boundsOf(positions: Float32Array, sizes?: Float32Array): Bounds {
  const bounds = { minX: Infinity, minY: Infinity, maxX: -Infinity, maxY: -Infinity };
  for (let i = 0; i < positions.length; i += 2) {
    const [x, y, halfWidth, halfHeight] = [positions[i]!, positions[i + 1]!, (sizes?.[i] ?? 0) / 2, (sizes?.[i + 1] ?? 0) / 2];
    bounds.minX = Math.min(bounds.minX, x - halfWidth);
    bounds.minY = Math.min(bounds.minY, y - halfHeight);
    bounds.maxX = Math.max(bounds.maxX, x + halfWidth);
    bounds.maxY = Math.max(bounds.maxY, y + halfHeight);
  }
  return bounds;
}

/** The mean area of the nodes that are not merged. The one with the focus always is one of them. */
function usualArea({ counts, representatives }: FisheyeView, sizes: Float32Array): number {
  let [sum, single] = [0, 0];
  for (let i = 0; i < counts.length; i++) {
    if (counts[i] !== 1) continue;
    const node = representatives[i]! * 2;
    sum += sizes[node]! * sizes[node + 1]!;
    single++;
  }
  return sum / Math.max(1, single);
}

/** The area of a merged dot grows with its count. */
function sizesOf({ counts, representatives }: FisheyeView, spacing: number, own: Float32Array): Float32Array {
  const most = counts.reduce((a, b) => Math.max(a, b), 1);
  const sizes = new Float32Array(counts.length * 2);
  for (let i = 0; i < counts.length; i++) {
    const node = representatives[i]! * 2;
    if (counts[i] === 1) sizes.set(own.subarray(node, node + 2), i * 2);
    else sizes.fill(spacing * Math.max(SMALLEST, LARGEST * Math.sqrt(counts[i]! / most)), i * 2, i * 2 + 2);
  }
  return sizes;
}

/** Puts `node` at 0,0, and leaves enough room for nodes to be drawn at their own size. */
function place(view: FisheyeView, node: number, own: Float32Array): Placed {
  const { minX, minY, maxX, maxY } = boundsOf(view.positions);
  const spacing = Math.sqrt(usualArea(view, own) * ROOM);
  // As if the dots were spread evenly. On a line there is no area, only a length.
  const [width, height] = [maxX - minX, maxY - minY];
  const isLine = Math.min(width, height) === 0;
  const usual = isLine ? Math.max(width, height) / view.counts.length : Math.sqrt((width * height) / view.counts.length);
  const scale = usual > 0 && spacing > 0 ? spacing / usual : 1;
  const middle = pointAt(view.positions, view.itemOf[node]!);
  const positions = view.positions.map((value, i) => (value - (i % 2 === 0 ? middle.x : middle.y)) * scale);
  return { ...view, positions, sizes: sizesOf(view, spacing > 0 ? spacing : usual, own) };
}

/** Pairs of dots that have an edge between them, each once. */
function edgesBetween(edges: Uint32Array, dotOf: Uint32Array, dotCount: number): Uint32Array {
  const pairs = new Set<number>();
  for (let i = 0; i < edges.length; i += 2) {
    const [a, b] = [dotOf[edges[i]!]!, dotOf[edges[i + 1]!]!];
    if (a !== b) pairs.add(Math.min(a, b) * dotCount + Math.max(a, b));
  }
  const found = new Uint32Array(pairs.size * 2);
  let at = 0;
  for (const pair of pairs) {
    found[at++] = Math.floor(pair / dotCount);
    found[at++] = pair % dotCount;
  }
  return found;
}

/** Only lines between two single nodes have arrows. One to a merged dot may stand for many edges, in both directions. */
function arrowsOf(source: FocusSource, { edges, counts, dotOf }: Pick<Dots, 'edges' | 'counts' | 'dotOf'>): Uint8Array {
  const arrows = new Uint8Array(edges.length / 2);
  if (!source.directed) return arrows;
  const keyOf = (from: number, to: number) => from * counts.length + to;
  const directions = new Set<number>();
  for (let i = 0; i < source.edges.length; i += 2) {
    const [tail, head] = [dotOf[source.edges[i]!]!, dotOf[source.edges[i + 1]!]!];
    if (counts[tail] === 1 && counts[head] === 1) directions.add(keyOf(tail, head));
  }
  return arrows.map((_, i) => {
    const [from, to] = [edges[i * 2]!, edges[i * 2 + 1]!];
    return (directions.has(keyOf(from, to)) ? ARROW_AT.end : 0) | (directions.has(keyOf(to, from)) ? ARROW_AT.start : 0);
  });
}

/** Splits the nodes into sets that are together both `before` and `after`. */
function piecesOf(before: FisheyeView, after: FisheyeView) {
  const known = new Map<number, number>();
  const pieceOf = new Uint32Array(before.itemOf.length);
  const [nodes, counts] = [[] as number[], [] as number[]];
  for (let node = 0; node < before.itemOf.length; node++) {
    const key = before.itemOf[node]! * after.counts.length + after.itemOf[node]!;
    let piece = known.get(key);
    if (piece === undefined) {
      piece = nodes.push(node) - 1;
      counts.push(0);
      known.set(key, piece);
    }
    counts[piece]!++;
    pieceOf[node] = piece;
  }
  const looksLikeItself = (node: number) => before.counts[before.itemOf[node]!] === 1 || after.counts[after.itemOf[node]!] === 1;
  // One node on its way between two merged dots is shown as merged throughout.
  const shown = Uint32Array.from(counts, (count, piece) => (looksLikeItself(nodes[piece]!) ? 1 : Math.max(count, 2)));
  return { pieceOf, nodes: Uint32Array.from(nodes), counts: shown };
}

/** The middle of each item's nodes in the graph as it is in the file. */
function homesOf({ itemOf, counts }: FisheyeView, positions: Float32Array): Float32Array {
  const sums = new Float64Array(counts.length * 2);
  for (let node = 0; node < itemOf.length; node++) {
    sums[itemOf[node]! * 2]! += positions[node * 2]!;
    sums[itemOf[node]! * 2 + 1]! += positions[node * 2 + 1]!;
  }
  return Float32Array.from(sums, (sum, i) => sum / counts[i >> 1]!);
}

/** Both numbers of each of the chosen places. */
function pairsAt(values: Float32Array, places: ArrayLike<number>): Float32Array {
  const pairs = new Float32Array(places.length * 2);
  for (let i = 0; i < places.length; i++) pairs.set(values.subarray(places[i]! * 2, places[i]! * 2 + 2), i * 2);
  return pairs;
}

const relativeTo = ({ x, y }: Point, positions: Float32Array) => positions.map((value, i) => value - (i % 2 === 0 ? x : y));

/** Every dot starts in the middle of its nodes. */
function fromFile({ positions }: FocusSource, after: Placed, arrows: Uint8Array, origin: Point): MovingDots {
  const { positions: ends, sizes, counts, representatives: nodes, itemOf: dotOf } = after;
  return {
    positions: relativeTo(origin, homesOf(after, positions)), ends, sizes, endSizes: sizes, counts, nodes, dotOf, edges: after.edges, arrows,
  };
}

function between(source: FocusSource, before: Placed, after: Placed, origin: Point): MovingDots {
  const own = source.sizes;
  const { pieceOf: dotOf, nodes, counts } = piecesOf(before, after);
  const edges = edgesBetween(source.edges, dotOf, nodes.length);
  const starts = nodes.map((node) => before.itemOf[node]!);
  const ends = nodes.map((node) => after.itemOf[node]!);
  const itself = pairsAt(own, nodes);
  const sizesIn = (sizes: Float32Array, places: Uint32Array) =>
    pairsAt(sizes, places).map((size, i) => (counts[i >> 1] === 1 ? itself[i]! : size));
  return {
    positions: relativeTo(origin, pairsAt(before.positions, starts)), ends: pairsAt(after.positions, ends),
    sizes: sizesIn(before.sizes, starts), endSizes: sizesIn(after.sizes, ends),
    counts, nodes, dotOf, edges, arrows: arrowsOf(source, { edges, counts, dotOf }),
  };
}

/** Answers what the graph looks like around a node. The costly part is done once, for the first question. */
export function createFocus(source: FocusSource, createFisheye: CreateFisheye) {
  let fisheye: Fisheye | undefined;
  const views = new Map<number, Placed>();
  const viewOf = (node: number): Placed => {
    const known = views.get(node);
    if (known) return known;
    fisheye ??= createFisheye(source);
    const { minX, minY, maxX, maxY } = source.bounds;
    const view = place(fisheye.focus(node, { width: maxX - minX || 1, height: maxY - minY || 1 }), node, source.sizes);
    views.set(node, view);
    return view;
  };

  /** `from` is the node that has the focus now. Without it, the graph is shown as in the file. */
  return (node: number, from?: number): FocusedGraph => {
    const before = from === undefined ? undefined : viewOf(from);
    const after = viewOf(node);
    for (const old of views.keys()) {
      if (old !== node && old !== from) views.delete(old);
    }
    const { positions, sizes, counts, representatives: nodes, edges, itemOf: dotOf } = after;
    const arrows = arrowsOf(source, { edges, counts, dotOf });
    const origin = before ? pointAt(before.positions, before.itemOf[node]!) : pointAt(source.positions, node);
    return {
      dots: { positions, sizes, counts, nodes, edges, arrows, dotOf }, bounds: boundsOf(positions, sizes), origin,
      moving: before ? between(source, before, after, origin) : fromFile(source, after, arrows, origin),
    };
  };
}
