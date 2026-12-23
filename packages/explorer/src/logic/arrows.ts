import type { SceneData } from '../data/extract.js';
import { type Point, type Size, toScreen, type View, visibleBounds } from './camera.js';
import { ARROW_LENGTH } from './sizes.js';

/** The tip in pixels, y down, and the direction it points as a unit vector. */
export interface PlacedArrow {
  x: number;
  y: number;
  dx: number;
  dy: number;
}

/** With more heads than this on screen, arrowheads would only add clutter, so none are drawn. */
export const MAX_ARROWS = 1_000;

/** An arrowhead at the end of a curve. Null if there is no room for it. */
function arrowAt(start: Point, control: Point, end: Point): PlacedArrow | null {
  if (Math.hypot(end.x - start.x, end.y - start.y) < ARROW_LENGTH) return null;
  const length = Math.hypot(end.x - control.x, end.y - control.y);
  if (length === 0) return null;
  return { x: end.x, y: end.y, dx: (end.x - control.x) / length, dy: (end.y - control.y) / length };
}

/** Arrowheads for edges that end on screen. Looks at every edge, so the loop creates nothing for the rest. */
export function arrowsFor(scene: SceneData, view: View, size: Size): PlacedArrow[] {
  if (!scene.directed) return [];
  const { curves, curveStarts } = scene.geometry;
  const { minX, minY, maxX, maxY } = visibleBounds(view, size, 0);
  const pointAt = (i: number) => toScreen(view, size, { x: curves[i]!, y: curves[i + 1]! });
  const isOnScreen = (i: number) => {
    const [x, y] = [curves[i]!, curves[i + 1]!];
    return x >= minX && x <= maxX && y >= minY && y <= maxY;
  };
  const arrows: PlacedArrow[] = [];
  let heads = 0;
  for (let edge = 0; edge < scene.edgeCount; edge++) {
    const [start, end] = [curveStarts[edge]! * 8, curveStarts[edge + 1]! * 8];
    if (start === end || !isOnScreen(end - 2)) continue;
    if (++heads > MAX_ARROWS) return [];
    const arrow = arrowAt(pointAt(start), pointAt(end - 4), pointAt(end - 2));
    if (arrow) arrows.push(arrow);
  }
  return arrows;
}
