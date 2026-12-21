import type { SceneData } from '../data/extract.js';
import { type Point, type Size, toScreen, type View, visibleBounds } from './camera.js';
import { ARROW_LENGTH, nodeRadius } from './sizes.js';

/** The tip in pixels, y down, and the direction it points as a unit vector. */
export interface PlacedArrow {
  x: number;
  y: number;
  dx: number;
  dy: number;
}

/** With more heads than this on screen, arrowheads would only add clutter, so none are drawn. */
export const MAX_ARROWS = 1_000;

/**
 * An arrowhead whose tip touches the dot of the head. Null if there is no room for it between the
 * two dots, which also rules out self-loops.
 */
function arrowBetween(tail: Point, head: Point, radius: number): PlacedArrow | null {
  const length = Math.hypot(head.x - tail.x, head.y - tail.y);
  if (length < 2 * radius + ARROW_LENGTH) return null;
  const dx = (head.x - tail.x) / length;
  const dy = (head.y - tail.y) / length;
  return { x: head.x - dx * radius, y: head.y - dy * radius, dx, dy };
}

/** Arrowheads for edges whose head is on screen. Looks at every edge, so the loop creates nothing for the rest. */
export function arrowsFor(scene: SceneData, view: View, size: Size): PlacedArrow[] {
  if (!scene.directed) return [];
  const { edges, positions } = scene;
  const { minX, minY, maxX, maxY } = visibleBounds(view, size, 0);
  const pointOf = (node: number): Point => ({ x: positions[node * 2]!, y: positions[node * 2 + 1]! });
  const isOnScreen = (node: number) => {
    const x = positions[node * 2]!;
    const y = positions[node * 2 + 1]!;
    return x >= minX && x <= maxX && y >= minY && y <= maxY;
  };
  const radius = nodeRadius(scene.nodeCount, view.scale);
  const arrows: PlacedArrow[] = [];
  let heads = 0;
  for (let i = 0; i < edges.length; i += 2) {
    const head = edges[i + 1]!;
    if (!isOnScreen(head)) continue;
    if (++heads > MAX_ARROWS) return [];
    const arrow = arrowBetween(toScreen(view, size, pointOf(edges[i]!)), toScreen(view, size, pointOf(head)), radius);
    if (arrow) arrows.push(arrow);
  }
  return arrows;
}
