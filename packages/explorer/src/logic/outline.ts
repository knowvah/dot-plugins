/** How the overview draws a node. Other shapes are drawn as ovals. */
export const OUTLINE = { oval: 0, box: 1, none: 2 } as const;

/** Half the width and height of a node. */
export interface Radius {
  x: number;
  y: number;
}

/**
 * How far a point, given from the middle of a node, is outside the node's outline. Negative inside.
 * For an oval it is exact on the outline and close to it nearby, which is where it matters.
 */
export function distanceToOutline(outline: number, radius: Radius, dx: number, dy: number): number {
  if (outline !== OUTLINE.oval) {
    const [beyondX, beyondY] = [Math.abs(dx) - radius.x, Math.abs(dy) - radius.y];
    const outside = Math.hypot(Math.max(beyondX, 0), Math.max(beyondY, 0));
    return outside > 0 ? outside : Math.max(beyondX, beyondY);
  }
  const reach = Math.hypot(dx / radius.x, dy / radius.y);
  if (reach === 0) return -Math.min(radius.x, radius.y);
  return (reach * (reach - 1)) / Math.hypot(dx / radius.x ** 2, dy / radius.y ** 2);
}
