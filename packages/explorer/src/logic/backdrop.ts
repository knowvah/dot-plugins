import type { BackdropItem } from '../data/backdrop.js';
import { type Size, type View, visibleBounds } from './camera.js';
import { type Drawing, parseXdot } from './xdot.js';

/** Clusters that are smaller than this on screen, in pixels, cannot be made out. */
const MIN_SIZE = 3;
/** With more clusters in view, only the largest are drawn. */
export const MAX_CLUSTERS = 1_000;

/** Finds what to draw behind the nodes and edges. */
export function createBackdrop(items: readonly BackdropItem[]) {
  const parsed = items.map(({ steps, bounds }) => ({
    drawing: steps.map(parseXdot), bounds, size: Math.max(bounds.maxX - bounds.minX, bounds.maxY - bounds.minY),
  }));
  return (view: View, size: Size): Drawing => {
    const area = visibleBounds(view, size, 0);
    let shown = parsed.filter(({ bounds, size: across }) => across * view.scale >= MIN_SIZE
      && bounds.maxX >= area.minX && bounds.minX <= area.maxX && bounds.maxY >= area.minY && bounds.minY <= area.maxY);
    if (shown.length > MAX_CLUSTERS) {
      const smallest = shown.map((item) => item.size).sort((a, b) => b - a)[MAX_CLUSTERS - 1]!;
      shown = shown.filter((item) => item.size >= smallest).slice(0, MAX_CLUSTERS);
    }
    return shown.flatMap(({ drawing }) => drawing);
  };
}
