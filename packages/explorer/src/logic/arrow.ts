import type { DrawStep } from './xdot.js';

/** In points, as Graphviz draws it unless told otherwise. */
const ARROW = { length: 10, halfWidth: 3.5 };

/** The ends of a line that have an arrowhead. Both are added up if both have one. */
export const ARROW_AT = { end: 1, start: 2 } as const;

/** At the end of a curve, pointing the way it ends. */
export function arrowhead(points: readonly number[]): DrawStep[] {
  const [fromX, fromY, x, y] = points.slice(-4) as [number, number, number, number];
  const length = Math.hypot(x - fromX, y - fromY);
  if (length === 0) return [];
  const [dx, dy] = [(x - fromX) / length, (y - fromY) / length];
  const [backX, backY] = [x - dx * ARROW.length, y - dy * ARROW.length];
  const [sideX, sideY] = [-dy * ARROW.halfWidth, dx * ARROW.halfWidth];
  return [{ op: 'polygon', filled: true, points: [x, y, backX + sideX, backY + sideY, backX - sideX, backY - sideY] }];
}
