/** Sizes in CSS pixels that placement and drawing must agree on. */
/** Nodes are never drawn smaller than this, so a large graph shows as dots. */
export const MIN_NODE_RADIUS = 0.5;
/** Below this, an outline could not be told from what is inside it. */
export const DOT_RADIUS = 4;
/** The line around the selected node is this far from it, and it and a selected edge are this thick. */
export const SELECTED_GAP = 4;
export const SELECTED_RADIUS = 7;
export const SELECTED_WIDTH = 2.5;
export const LABEL_FONT_SIZE = 11;
export const LABEL_HEIGHT = 14;
export const ARROW_LENGTH = 8;

/** Lines grow with the graph, but stay visible. */
export const lineWidth = (pixels: number, min: number): number => Math.max(pixels, min);

const MIN_OPACITY = 0.15;
/** The opacity of a line that would be this many pixels wide, if it were not widened to be visible. */
export const faded = (pixels: number): number => Math.min(1, Math.max(MIN_OPACITY, pixels * 2));

const PIXELS_PER_PIECE = 3;
const MIN_PIECES = 3;
const MAX_PIECES = 24;
/** How many straight pieces make a curve look smooth. A scene is 1 across, so `count` curves are about 1 / sqrt(count) long. */
export function curvePieces(count: number, scale: number): number {
  const pieces = Math.round(scale / Math.sqrt(Math.max(count, 1)) / PIXELS_PER_PIECE);
  return Math.min(Math.max(pieces, MIN_PIECES), MAX_PIECES);
}
