/** Sizes in CSS pixels that placement and drawing must agree on. */
export const NODE_RADIUS = 2.5;
export const MIN_NODE_RADIUS = 0.5;
/** The ring around the selected node, and how thick it and a selected edge are drawn. */
export const SELECTED_RADIUS = 7;
export const SELECTED_WIDTH = 2.5;
export const LABEL_FONT_SIZE = 11;
export const LABEL_HEIGHT = 14;
export const ARROW_LENGTH = 8;

/** Part of the usual distance between nodes that a dot's radius may take. */
const RADIUS_SHARE = 0.3;

/** A dot's radius in scene units. A scene is 1 across, so nodes are usually about 1 / sqrt(count) apart. */
export const sceneNodeRadius = (nodeCount: number): number => RADIUS_SHARE / Math.sqrt(Math.max(nodeCount, 1));

/** A dot's radius in pixels. Dots shrink when zoomed out, so a large graph does not become one solid shape. */
export const nodeRadius = (nodeCount: number, scale: number): number =>
  Math.min(NODE_RADIUS, Math.max(MIN_NODE_RADIUS, sceneNodeRadius(nodeCount) * scale));
