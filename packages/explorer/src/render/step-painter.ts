import { cssFont } from '../logic/font.js';
import { type DrawStep, FONT_FLAG, type Gradient, type Paint } from '../logic/xdot.js';

type Context = CanvasRenderingContext2D;
type Fill = string | CanvasGradient;
/** Finds a decoded image by the name in a step. */
export type FindImage = (name: string) => CanvasImageSource | undefined;
type StepOf<Op extends DrawStep['op']> = DrawStep & { op: Op };

/** What the steps so far have set. Every list of steps starts afresh. */
interface Pen {
  line: Fill;
  fill: Fill | Gradient;
  lineWidth: number;
  dashes: number[];
  isHidden: boolean;
  font: { name: string; size: number };
  flags: number;
}
const BLACK = '#000000';
const newPen = (): Pen => ({
  line: BLACK, fill: BLACK, lineWidth: 1, dashes: [], isHidden: false, font: { name: 'Times-Roman', size: 14 }, flags: 0,
});

const DASHES: Record<string, number[]> = { solid: [], dashed: [5, 2], dotted: [1, 5] };
const BOLD_WIDTH = 2;
const LINE_WIDTH = /^setlinewidth\(([\d.]+)\)$/;
/** SVG's limit for sharp corners. A canvas would let them reach further. */
const MITER_LIMIT = 4;

/** How thick lines at text are, and how far below it the middle of an underline is, as parts of the font size. */
const RULE = 0.1;
/** SVG's outer circle, as a part of the size of the shape. Also how far from its middle an inner one may be. */
const RADIAL = { radius: 0.75, offset: 0.5 };

/**
 * The color, or black if a canvas does not know it. A canvas ignores such a color and keeps the one before it, which is
 * why black is set first. In a gradient it would throw.
 */
function safeColor(context: Context, color: string): string {
  context.fillStyle = BLACK;
  context.fillStyle = color;
  return context.fillStyle;
}

function gradientFill(context: Context, { kind, from, to, stops }: Gradient): CanvasGradient {
  const [x0, y0, r0 = 0] = from as [number, number, number?];
  const [x1, y1, r1 = 0] = to as [number, number, number?];
  const gradient = kind === 'linear'
    ? context.createLinearGradient(x0, y0, x1, y1)
    : context.createRadialGradient(x0, y0, Math.abs(r0), x1, y1, Math.abs(r1));
  for (const { at, color } of stops) gradient.addColorStop(Math.min(1, Math.max(0, at)), safeColor(context, color));
  return gradient;
}
const paintOf = (context: Context, paint: Paint): Fill =>
  typeof paint === 'string' ? safeColor(context, paint) : gradientFill(context, paint);

/** x and y in turn: the middle and the size of the box around points. */
function boxAround(points: readonly number[]) {
  const box = { minX: Infinity, minY: Infinity, maxX: -Infinity, maxY: -Infinity };
  for (let i = 0; i + 1 < points.length; i += 2) {
    box.minX = Math.min(box.minX, points[i]!);
    box.maxX = Math.max(box.maxX, points[i]!);
    box.minY = Math.min(box.minY, points[i + 1]!);
    box.maxY = Math.max(box.maxY, points[i + 1]!);
  }
  return { x: (box.minX + box.maxX) / 2, y: (box.minY + box.maxY) / 2, width: box.maxX - box.minX, height: box.maxY - box.minY };
}

/**
 * Fills the current path the way the preview does: the circles are stretched to the shape, which has these points.
 * Of the circles in the file, only the direction from the outer to the inner one counts.
 */
function fillRadial(context: Context, { from, to, stops }: Gradient, points: readonly number[]): void {
  const { x, y, width, height } = boxAround(points);
  if (!(width > 0 && height > 0)) return;
  const [dx, dy] = [from[0]! - to[0]!, from[1]! - to[1]!];
  const offset = RADIAL.offset / (Math.hypot(dx, dy) || Infinity);
  context.save();
  context.translate(x, y);
  context.scale(width, height);
  context.fillStyle = gradientFill(context, {
    kind: 'radial', from: [dx * offset, dy * offset, 0], to: [0, 0, RADIAL.radius], stops,
  });
  context.fill();
  context.restore();
}

function setStyle(pen: Pen, style: string): void {
  if (Object.hasOwn(DASHES, style)) pen.dashes = DASHES[style]!;
  else if (style === 'bold') pen.lineWidth = BOLD_WIDTH;
  else if (style === 'invis') pen.isHidden = true;
  else pen.lineWidth = Number(LINE_WIDTH.exec(style)?.[1] ?? pen.lineWidth);
}

function fillShape(context: Context, { fill }: Pen, points: readonly number[]): void {
  if (typeof fill === 'object' && 'kind' in fill) return fillRadial(context, fill, points);
  context.fillStyle = fill;
  context.fill();
}

/** Outlines the current path. Fills it first if it is given the points of the shape. */
function finishShape(context: Context, pen: Pen, points?: readonly number[]): void {
  if (pen.isHidden) return;
  if (points) fillShape(context, pen, points);
  // A canvas ignores a width of 0, so the previous one would be used.
  if (!(pen.lineWidth > 0)) return;
  context.strokeStyle = pen.line;
  context.lineWidth = pen.lineWidth;
  context.setLineDash(pen.dashes);
  context.stroke();
}

function tracePolygon(context: Context, points: number[]): void {
  context.beginPath();
  for (let i = 0; i < points.length; i += 2) context.lineTo(points[i]!, points[i + 1]!);
}

function traceCurve(context: Context, points: number[]): void {
  context.beginPath();
  context.moveTo(points[0] ?? 0, points[1] ?? 0);
  for (let i = 2; i + 5 < points.length; i += 6) {
    context.bezierCurveTo(points[i]!, points[i + 1]!, points[i + 2]!, points[i + 3]!, points[i + 4]!, points[i + 5]!);
  }
}

/** Browsers round the heights of a font, so it is measured at a size where that does not matter. */
const MEASURING_SIZE = 1_000;
const PLAIN = FONT_FLAG.bold | FONT_FLAG.italic;

/** Heights above and below the baseline, in points. */
function heightsOf(context: Context, { flags, font: { name, size } }: Pen) {
  context.font = cssFont(name, MEASURING_SIZE, flags);
  const { fontBoundingBoxAscent, fontBoundingBoxDescent } = context.measureText('');
  return { ascent: (fontBoundingBoxAscent / MEASURING_SIZE) * size, descent: (fontBoundingBoxDescent / MEASURING_SIZE) * size };
}

/** Heights are up from the baseline, to the middle of the line. */
function drawRules(context: Context, { flags, font: { size } }: Pen, { left, width, ascent }: { left: number; width: number; ascent: number }): void {
  const thickness = RULE * size;
  const heights = { underline: -thickness, strike: ascent / 3, overline: ascent + thickness / 2 };
  for (const rule of ['underline', 'strike', 'overline'] as const) {
    if (flags & FONT_FLAG[rule]) context.fillRect(left, -heights[rule] - thickness / 2, width, thickness);
  }
}

/** How far text is moved up. Browsers use half the height of the font. */
function shiftOf(flags: number, { ascent, descent }: { ascent: number; descent: number }): number {
  if (flags & FONT_FLAG.subscript) return -(ascent + descent) / 2;
  return flags & FONT_FLAG.superscript ? (ascent + descent) / 2 : 0;
}

function drawText(context: Context, pen: Pen, { x, y, align, text }: StepOf<'text'>): void {
  if (pen.isHidden) return;
  const { flags, font: { name, size } } = pen;
  context.save();
  const heights = flags & ~PLAIN ? heightsOf(context, pen) : { ascent: 0, descent: 0 };
  context.font = cssFont(name, size, flags);
  context.fillStyle = pen.line;
  const { width } = context.measureText(text);
  context.translate(x, y + shiftOf(flags, heights));
  // The drawing has y up, but text must not be upside down.
  context.scale(1, -1);
  const left = align < 0 ? 0 : align > 0 ? -width : -width / 2;
  context.fillText(text, left, 0);
  drawRules(context, pen, { left, width, ascent: heights.ascent });
  context.restore();
}

function drawImage(context: Context, pen: Pen, { x, y, width, height, name }: StepOf<'image'>, find: FindImage): void {
  const image = pen.isHidden || !(width > 0 && height > 0) ? undefined : find(name);
  if (!image) return;
  context.save();
  // The drawing has y up, but an image must not be upside down.
  context.translate(x, y + height);
  context.scale(1, -1);
  context.drawImage(image, 0, 0, width, height);
  context.restore();
}

type Painter<Step> = (context: Context, pen: Pen, step: Step, find: FindImage) => void;
const PAINTERS: { [Op in DrawStep['op']]: Painter<StepOf<Op>> } = {
  oval(context, pen, { x, y, rx, ry, filled }) {
    context.beginPath();
    // Clockwise as seen on screen, like SVG, so that dashes are in the same places.
    context.ellipse(x, y, Math.abs(rx), Math.abs(ry), 0, 0, -2 * Math.PI, true);
    finishShape(context, pen, filled ? [x - rx, y - ry, x + rx, y + ry] : undefined);
  },
  polygon(context, pen, { points, filled }) {
    tracePolygon(context, points);
    context.closePath();
    finishShape(context, pen, filled ? points : undefined);
  },
  curve(context, pen, { points, filled }) {
    traceCurve(context, points);
    finishShape(context, pen, filled ? points : undefined);
  },
  line(context, pen, { points }) {
    tracePolygon(context, points);
    finishShape(context, pen);
  },
  text: drawText,
  image: drawImage,
  fill(context, pen, { paint }) {
    pen.fill = typeof paint === 'object' && paint.kind === 'radial' ? paint : paintOf(context, paint);
  },
  pen: (context, pen, { paint }) => void (pen.line = paintOf(context, paint)),
  font: (_, pen, { name, size }) => void (pen.font = { name, size }),
  flags: (_, pen, { bits }) => void (pen.flags = bits),
  style: (_, pen, { style }) => setStyle(pen, style),
  move: (context, _, { dx, dy }) => context.translate(dx, dy),
};

/**
 * Draws one list of steps. The context must already turn points of the file, y up, into pixels. An image that
 * `find` does not have is left out.
 */
export function paintSteps(context: Context, steps: readonly DrawStep[], find: FindImage): void {
  const pen = newPen();
  const isMoved = steps[0]?.op === 'move';
  if (isMoved) context.save();
  context.miterLimit = MITER_LIMIT;
  for (const step of steps) (PAINTERS[step.op] as Painter<DrawStep>)(context, pen, step, find);
  if (isMoved) context.restore();
}
