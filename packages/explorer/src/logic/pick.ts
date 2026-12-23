import type { SceneData } from '../data/extract.js';
import type { ItemKind } from '../data/protocol.js';
import type { SpatialIndex } from '../data/spatial.js';
import { type Point, type Size, toScene, type View } from './camera.js';
import { distanceToOutline, OUTLINE } from './outline.js';

/** A node or an edge, by its index in the scene. */
export interface Item {
  kind: ItemKind;
  index: number;
}

export interface PickSource {
  scene: SceneData;
  nodes: SpatialIndex;
  /** Finds edges by the boxes around them, so what it returns may still be far from the point. */
  edges: SpatialIndex;
}

/** How far outside a node, or from a curve, a click may land. In pixels. */
export const NODE_REACH = 5;
export const EDGE_REACH = 4;

/** Squared distance from a point to the line between two others. */
function distanceToLine({ x, y }: Point, a: Point, b: Point): number {
  const [dx, dy] = [b.x - a.x, b.y - a.y];
  const lengthSquared = dx * dx + dy * dy;
  const along = lengthSquared === 0 ? 0 : ((x - a.x) * dx + (y - a.y) * dy) / lengthSquared;
  const part = Math.min(Math.max(along, 0), 1);
  return (x - a.x - part * dx) ** 2 + (y - a.y - part * dy) ** 2;
}

const PIECES = 16;
/** Squared distance from a point to the curve whose eight numbers start at `at`, taken as short straight pieces. */
function distanceToCurve(point: Point, curves: Float32Array, at: number): number {
  const on = (t: number, axis: 0 | 1) => {
    const u = 1 - t;
    const [a, b, c, d] = [curves[at + axis]!, curves[at + 2 + axis]!, curves[at + 4 + axis]!, curves[at + 6 + axis]!];
    return u * u * u * a + 3 * u * u * t * b + 3 * u * t * t * c + t * t * t * d;
  };
  let nearestSoFar = Infinity;
  let from = { x: on(0, 0), y: on(0, 1) };
  for (let i = 1; i <= PIECES; i++) {
    const to = { x: on(i / PIECES, 0), y: on(i / PIECES, 1) };
    nearestSoFar = Math.min(nearestSoFar, distanceToLine(point, from, to));
    from = to;
  }
  return nearestSoFar;
}

/** The item with the smallest distance, up to `reach`. Of equals, the lowest index. */
function nearest(index: SpatialIndex, { x, y }: Point, reach: number, distanceTo: (item: number) => number) {
  let best: number | undefined;
  let bestDistance = reach;
  for (const item of index.search(x - reach, y - reach, x + reach, y + reach)) {
    const distance = distanceTo(item);
    if (distance > bestDistance || (distance === bestDistance && best !== undefined && item > best)) continue;
    best = item;
    bestDistance = distance;
  }
  return best;
}

/** What a click at `point` on the screen means. A node wins over an edge, because edges run into nodes. */
export function pick({ scene, nodes, edges }: PickSource, view: View, size: Size, point: Point): Item | undefined {
  const { positions, geometry: { sizes, outlines, curves, curveStarts } } = scene;
  const at = toScene(view, size, point);
  const distanceToNode = (node: number) => {
    const radius = { x: sizes[node * 2]! / 2, y: sizes[node * 2 + 1]! / 2 };
    // A node without a size is a point, and an oval of no size cannot be measured from.
    const outline = radius.x > 0 && radius.y > 0 ? outlines[node]! : OUTLINE.box;
    return distanceToOutline(outline, radius, at.x - positions[node * 2]!, at.y - positions[node * 2 + 1]!);
  };
  const node = nearest(nodes, at, NODE_REACH / view.scale, distanceToNode);
  if (node !== undefined) return { kind: 'node', index: node };
  const distanceToEdge = (edge: number) => {
    let squared = Infinity;
    for (let i = curveStarts[edge]!; i < curveStarts[edge + 1]!; i++) squared = Math.min(squared, distanceToCurve(at, curves, i * 8));
    return Math.sqrt(squared);
  };
  const edge = nearest(edges, at, EDGE_REACH / view.scale, distanceToEdge);
  return edge === undefined ? undefined : { kind: 'edge', index: edge };
}

/** The node whose middle is closest to a point of the scene, however far. Undefined in an empty graph. */
export function closestNode({ positions }: SceneData, { x, y }: Point): number | undefined {
  let best: number | undefined;
  let bestSquared = Infinity;
  for (let i = 0; i < positions.length; i += 2) {
    const squared = (positions[i]! - x) ** 2 + (positions[i + 1]! - y) ** 2;
    if (squared < bestSquared) [best, bestSquared] = [i / 2, squared];
  }
  return best;
}
