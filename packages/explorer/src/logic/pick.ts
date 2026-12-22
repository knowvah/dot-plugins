import type { SceneData } from '../data/extract.js';
import type { ItemKind } from '../data/protocol.js';
import type { SpatialIndex } from '../data/spatial.js';
import { type Point, type Size, toScene, type View } from './camera.js';
import { nodeRadius } from './sizes.js';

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

/** How far from the rim of a dot, or from a line, a click may land. In pixels. */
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

/** The item with the smallest squared distance within `reach`. Of equals, the lowest index. */
function nearest(index: SpatialIndex, { x, y }: Point, reach: number, distanceTo: (item: number) => number) {
  let best: number | undefined;
  let bestDistance = reach * reach;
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
  const { positions } = scene;
  const at = toScene(view, size, point);
  const pointOf = (node: number): Point => ({ x: positions[node * 2]!, y: positions[node * 2 + 1]! });
  const nodeReach = (nodeRadius(scene.nodeCount, view.scale) + NODE_REACH) / view.scale;
  const node = nearest(nodes, at, nodeReach, (item) => distanceToLine(at, pointOf(item), pointOf(item)));
  if (node !== undefined) return { kind: 'node', index: node };
  const edge = nearest(edges, at, EDGE_REACH / view.scale, (item) =>
    distanceToLine(at, pointOf(scene.edges[item * 2]!), pointOf(scene.edges[item * 2 + 1]!)));
  return edge === undefined ? undefined : { kind: 'edge', index: edge };
}
