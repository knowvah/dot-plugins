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

/** A small graph is shown at most this many pixels per point of the file, rather than as huge shapes. */
const MAX_FITTED_ZOOM = 4;

/** Shows everything within the bounds. `unit` is the size of a point in the scene. */
export function fitView({ minX, minY, maxX, maxY }: Bounds, unit: number, { width, height }: Size): View {
  // A scene is 1 across, so an empty one is shown at that scale.
  const [across, up] = maxX === minX && maxY === minY ? [1, 1] : [maxX - minX, maxY - minY];
  const scale = Math.min(Math.max(width, 1) / across, Math.max(height, 1) / up);
  return { cx: (minX + maxX) / 2, cy: (minY + maxY) / 2, scale: Math.min(FIT * scale, MAX_FITTED_ZOOM / unit) };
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

/** Moves a point to the middle, and zooms in if text would be too small to read. Never zooms out. `readable` is a scale. */
export function centreOn(view: View, { x, y }: Point, readable: number, range: ZoomRange): View {
  return { cx: x, cy: y, scale: Math.max(view.scale, Math.min(readable, range.max)) };
}

/**
 * A view on the way between two others, with `part` from 0 to 1. The point 0,0 crosses the screen in a straight
 * line, which is what the eye follows when that is the node that was clicked.
 */
export function viewBetween(from: View, to: View, part: number): View {
  const scale = from.scale * (to.scale / from.scale) ** part;
  const across = (a: number, b: number) => (a * from.scale * (1 - part) + b * to.scale * part) / scale;
  return { cx: across(from.cx, to.cx), cy: across(from.cy, to.cy), scale };
}
