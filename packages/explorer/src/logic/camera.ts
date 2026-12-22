/** The scene point at the centre of the view, and pixels per scene unit. */
export interface View {
  cx: number;
  cy: number;
  scale: number;
}

export interface Size {
  width: number;
  height: number;
}

export interface Point {
  x: number;
  y: number;
}

export interface Bounds {
  minX: number;
  minY: number;
  maxX: number;
  maxY: number;
}

export interface ZoomRange {
  min: number;
  max: number;
}

/** Part of the view the graph fills when fitted. */
const FIT = 0.9;
const MIN_ZOOM = 0.5;
/** Positions are 32-bit, so they can be out by 3e-8. At this scale that is an eighth of a pixel. */
const MAX_SCALE = 4e6;

/** Scene points have y up; screen points are pixels from the top left, with y down. */
export function toScreen(view: View, size: Size, point: Point): Point {
  return {
    x: size.width / 2 + (point.x - view.cx) * view.scale,
    y: size.height / 2 - (point.y - view.cy) * view.scale,
  };
}

export function toScene(view: View, size: Size, point: Point): Point {
  return {
    x: view.cx + (point.x - size.width / 2) / view.scale,
    y: view.cy - (point.y - size.height / 2) / view.scale,
  };
}

/** The part of the scene on screen, plus `margin` pixels on every side. */
export function visibleBounds(view: View, size: Size, margin: number): Bounds {
  const { cx, cy } = view;
  const halfWidth = (size.width / 2 + margin) / view.scale;
  const halfHeight = (size.height / 2 + margin) / view.scale;
  return { minX: cx - halfWidth, minY: cy - halfHeight, maxX: cx + halfWidth, maxY: cy + halfHeight };
}

function reach(positions: Float32Array, axis: 0 | 1): number {
  let furthest = 0;
  for (let i = axis; i < positions.length; i += 2) furthest = Math.max(furthest, Math.abs(positions[i]!));
  return furthest;
}

/** Shows every node. The scene is centred on 0, so the view is too. */
export function fitView(positions: Float32Array, { width, height }: Size): View {
  const halfWidth = reach(positions, 0);
  const halfHeight = reach(positions, 1);
  // A scene is 1 across, so a single point is shown at the scale of a scene that size.
  const [x, y] = halfWidth === 0 && halfHeight === 0 ? [0.5, 0.5] : [halfWidth, halfHeight];
  const scale = Math.min(Math.max(width, 1) / (2 * x), Math.max(height, 1) / (2 * y));
  return { cx: 0, cy: 0, scale: FIT * scale };
}

export function zoomRange(fitted: View): ZoomRange {
  return { min: fitted.scale * MIN_ZOOM, max: Math.max(fitted.scale, MAX_SCALE) };
}

/** Moves the graph by a number of pixels, as if dragged. */
export function panBy({ cx, cy, scale }: View, dx: number, dy: number): View {
  return { cx: cx - dx / scale, cy: cy + dy / scale, scale };
}

export interface Zoom {
  /** The screen point that stays still. */
  cursor: Point;
  factor: number;
  range: ZoomRange;
}

export function zoomAt(view: View, size: Size, { cursor, factor, range }: Zoom): View {
  const scale = Math.min(Math.max(view.scale * factor, range.min), range.max);
  if (scale === view.scale) return view;
  const { x, y } = toScene(view, size, cursor);
  return {
    cx: x - (cursor.x - size.width / 2) / scale,
    cy: y + (cursor.y - size.height / 2) / scale,
    scale,
  };
}

/** A panel in the top right corner, by its left and bottom edges in pixels. */
export interface Corner {
  left: number;
  bottom: number;
}

/**
 * How far to move the graph sideways so that a panel does not cover `point`. Zero if it does not,
 * or if there is no room beside the panel.
 */
export function shiftClearOf({ left, bottom }: Corner, { x, y }: Point, margin: number): number {
  const isCovered = x > left - margin && y < bottom + margin;
  return isCovered && left > 2 * margin ? left - margin - x : 0;
}

/** Pixels between neighbours, if nodes were spread evenly, that leave room to read labels. */
const READABLE_SPACING = 60;

/** Moves a point to the middle, and zooms in if its neighbours would be too close to read. Never zooms out. */
export function centreOn(view: View, { x, y }: Point, nodeCount: number, range: ZoomRange): View {
  const readable = Math.min(READABLE_SPACING * Math.sqrt(nodeCount), range.max);
  return { cx: x, cy: y, scale: Math.max(view.scale, readable) };
}
