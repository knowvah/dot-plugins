import type { AttributeView, GraphReader } from '@knowvah/dot-engine/api';
import type { Bounds } from '../logic/camera.js';
import type { EmbeddedImages } from '../logic/image-size.js';
import { OUTLINE } from '../logic/outline.js';
import { overviewColors } from '../logic/overview-colors.js';
import { parseSpline, straight } from '../logic/spline.js';
import { toWebColors } from '../logic/web-colors.js';
import { type BackdropItem, readBackdrop, turn } from './backdrop.js';

/** Where a point of the file is in the scene: `x * unit + left`, `y * unit + bottom`, after `turn`. */
export interface Frame {
  unit: number;
  left: number;
  bottom: number;
  /** Whether the picture is turned a quarter to the left. */
  turned: boolean;
}

/** What the graph looks like, in scene units. */
export interface Geometry {
  /** For drawing steps from the file. `unit` is smaller than the positions imply if nodes had to shrink to fit. */
  frame: Frame;
  /** Width and height per node. */
  sizes: Float32Array;
  /** An `OUTLINE` per node. */
  outlines: Uint8Array;
  /** Four control points, as x, y pairs, per segment. */
  curves: Float32Array;
  /** Edge i has segments `curveStarts[i]` up to `curveStarts[i + 1]`. */
  curveStarts: Uint32Array;
  /** Red, green, blue and opacity: per node for its inside and its line, and per edge. */
  nodeFills: Uint8ClampedArray;
  nodeLines: Uint8ClampedArray;
  edgeLines: Uint8ClampedArray;
  /** Whether the file says how to draw its items. If not, `default-steps.ts` makes that up. */
  hasSteps: boolean;
  /** The page and its clusters. */
  backdrop: BackdropItem[];
  /** What the drawing steps may show as images. */
  images: EmbeddedImages;
  /** Around all of it. */
  bounds: Bounds;
}

const POINTS_PER_INCH = 72;
/** Graphviz's defaults, in points. */
const MIN_SIZE = { width: 54, height: 36 };
const POINT_SIZE = 3.6;
const LINE_HEIGHT = 16.8;
const PADDING = { x: 16, y: 8 };
/** The usual width of a character in the default font. Only the overview and files without sizes rely on it. */
const CHARACTER_WIDTH = 6.6;
/** An oval around a box touches its corners if it is this much larger. */
const OVAL_AROUND_BOX = Math.SQRT2;
/** Neighbours are usually this many node widths apart, once nodes have shrunk to fit. */
const ROOM = 1.8;

const BOXES = new Set(['box', 'rect', 'rectangle', 'square', 'record', 'Mrecord', 'note', 'tab', 'folder', 'box3d', 'component']);
const UNDRAWN = new Set(['none', 'plain', 'plaintext']);
const LINE_BREAK = /\\[nlr]|\n/;

function valuesOf(item: { attributes(): Iterable<AttributeView> }, wanted: ReadonlySet<string>): Map<string, string> {
  const values = new Map<string, string>();
  for (const { key, value } of item.attributes()) if (wanted.has(key)) values.set(key, value);
  return values;
}

const inches = (text: string | undefined): number | undefined => {
  const value = Number(text || NaN);
  return Number.isFinite(value) && value >= 0 ? value * POINTS_PER_INCH : undefined;
};

const outlineOf = (shape: string | undefined): number =>
  shape === undefined ? OUTLINE.oval : BOXES.has(shape) ? OUTLINE.box : UNDRAWN.has(shape) ? OUTLINE.none : OUTLINE.oval;

/** In points: about what Graphviz would make it, for a file that does not say. */
function sizeFor(label: string, shape: string | undefined): { width: number; height: number } {
  if (shape === 'point') return { width: POINT_SIZE, height: POINT_SIZE };
  const lines = label.split(LINE_BREAK);
  const text = { width: Math.max(...lines.map((line) => line.length)) * CHARACTER_WIDTH, height: lines.length * LINE_HEIGHT };
  const around = outlineOf(shape) === OUTLINE.oval ? OVAL_AROUND_BOX : 1;
  return {
    width: Math.max(MIN_SIZE.width, text.width * around + PADDING.x),
    height: Math.max(MIN_SIZE.height, text.height * around + PADDING.y),
  };
}

function middleOf(values: Float64Array): number {
  return values.sort()[values.length >> 1] ?? 0;
}

/** The usual distance between neighbours in the scene. Without edges, as if nodes were spread evenly. */
function usualDistance(positions: Float32Array, edges: Uint32Array): number {
  const lengths = new Float64Array(edges.length / 2);
  let count = 0;
  for (let i = 0; i < edges.length; i += 2) {
    const [tail, head] = [edges[i]! * 2, edges[i + 1]! * 2];
    const length = Math.hypot(positions[tail]! - positions[head]!, positions[tail + 1]! - positions[head + 1]!);
    if (length > 0) lengths[count++] = length;
  }
  return count > 0 ? middleOf(lengths.subarray(0, count)) : 1 / Math.sqrt(positions.length / 2);
}

const DRAWING = '_draw_';
const LABEL_DRAWING = '_ldraw_';
const NODE_KEYS = new Set(['width', 'height', 'shape', DRAWING, LABEL_DRAWING]);
const BLACK = [0, 0, 0, 255];

function readNodes(reader: GraphReader, turned: boolean, labelOf: (node: number) => string) {
  const sizes = new Float32Array(reader.nodeCount * 2);
  const outlines = new Uint8Array(reader.nodeCount);
  const nodeFills = new Uint8ClampedArray(reader.nodeCount * 4);
  const nodeLines = new Uint8ClampedArray(reader.nodeCount * 4);
  let known = 0;
  let hasSteps = false;
  for (const node of reader.nodes()) {
    const values = valuesOf(node, NODE_KEYS);
    const shape = values.get('shape');
    const [width, height] = [inches(values.get('width')), inches(values.get('height'))];
    if (width !== undefined && height !== undefined) known++;
    const guess = width === undefined || height === undefined ? sizeFor(labelOf(node.index), shape) : undefined;
    const size = [width ?? guess!.width, height ?? guess!.height];
    sizes.set(turned ? size.reverse() : size, node.index * 2);
    outlines[node.index] = outlineOf(shape);
    const { fill, line } = overviewColors(toWebColors(values.get(DRAWING) ?? '', () => node.attributes()));
    nodeFills.set(shape === 'point' && !values.get(DRAWING) ? BLACK : fill, node.index * 4);
    nodeLines.set(line, node.index * 4);
    if (values.get(DRAWING) || values.get(LABEL_DRAWING)) hasSteps = true;
  }
  return { known, hasSteps, nodes: { sizes, outlines, nodeFills, nodeLines } };
}

/** How far along the line from the middle of a node, in the direction dx, dy, its outline is. */
function reachOf({ sizes, outlines }: Pick<Geometry, 'sizes' | 'outlines'>, node: number, dx: number, dy: number): number {
  const [across, up] = [Math.abs(dx) / (sizes[node * 2]! / 2), Math.abs(dy) / (sizes[node * 2 + 1]! / 2)];
  const reach = 1 / (outlines[node] === OUTLINE.oval ? Math.hypot(across, up) : Math.max(across, up));
  return Number.isFinite(reach) ? reach : 0;
}

export interface Layout {
  positions: Float32Array;
  edges: Uint32Array;
}

/** From outline to outline. Nothing if the two overlap, or for a loop. */
function straightEdge({ positions, edges }: Layout, nodes: Pick<Geometry, 'sizes' | 'outlines'>, edge: number): number[] {
  const [tail, head] = [edges[edge * 2]!, edges[edge * 2 + 1]!];
  const [x, y] = [positions[tail * 2]!, positions[tail * 2 + 1]!];
  const [dx, dy] = [positions[head * 2]! - x, positions[head * 2 + 1]! - y];
  if (dx === 0 && dy === 0) return [];
  const [start, end] = [reachOf(nodes, tail, dx, dy), 1 - reachOf(nodes, head, dx, dy)];
  if (start >= end) return [];
  return straight([x + dx * start, y + dy * start], [x + dx * end, y + dy * end]);
}

const EDGE_KEYS = new Set(['pos', DRAWING]);

function readEdges(reader: GraphReader, layout: Layout, nodes: Pick<Geometry, 'sizes' | 'outlines'>, frame: Frame) {
  const curves: number[] = [];
  const curveStarts = new Uint32Array(reader.edgeCount + 1);
  const edgeLines = new Uint8ClampedArray(reader.edgeCount * 4);
  let hasSteps = false;
  const { unit, left, bottom, turned } = frame;
  for (const edge of reader.edges()) {
    const values = valuesOf(edge, EDGE_KEYS);
    edgeLines.set(overviewColors(toWebColors(values.get(DRAWING) ?? '', () => edge.attributes())).line, edge.index * 4);
    if (values.get(DRAWING)) hasSteps = true;
    const own = parseSpline(values.get('pos') ?? '');
    for (let i = 0; i < own.length; i += 2) {
      const [x, y] = turn(own[i]!, own[i + 1]!, turned);
      curves.push(x * unit + left, y * unit + bottom);
    }
    if (own.length === 0) for (const value of straightEdge(layout, nodes, edge.index)) curves.push(value);
    curveStarts[edge.index + 1] = curves.length / 8;
  }
  return { hasSteps, edges: { curves: Float32Array.from(curves), curveStarts, edgeLines } };
}

/** A curve stays within its control points. */
function boundsOf({ positions }: Layout, sizes: Float32Array, curves: Float32Array, backdrop: BackdropItem[]): Bounds {
  const bounds = { minX: Infinity, minY: Infinity, maxX: -Infinity, maxY: -Infinity };
  const include = (x: number, y: number, halfWidth = 0, halfHeight = 0) => {
    bounds.minX = Math.min(bounds.minX, x - halfWidth);
    bounds.minY = Math.min(bounds.minY, y - halfHeight);
    bounds.maxX = Math.max(bounds.maxX, x + halfWidth);
    bounds.maxY = Math.max(bounds.maxY, y + halfHeight);
  };
  for (let i = 0; i < positions.length; i += 2) include(positions[i]!, positions[i + 1]!, sizes[i]! / 2, sizes[i + 1]! / 2);
  for (let i = 0; i < curves.length; i += 2) include(curves[i]!, curves[i + 1]!);
  for (const { bounds: { minX, minY, maxX, maxY } } of backdrop) {
    include(minX, minY);
    include(maxX, maxY);
  }
  return positions.length > 0 ? bounds : { minX: 0, minY: 0, maxX: 0, maxY: 0 };
}

/**
 * Reads curves and sizes, and makes up what the file leaves out. If it gives no sizes at all, its positions may
 * be meant for dots, so nodes are drawn small enough for neighbours to fit.
 */
export function readGeometry(reader: GraphReader, layout: Layout, frame: Frame, labelOf: (node: number) => string): Omit<Geometry, 'images'> {
  const { known, hasSteps, nodes } = readNodes(reader, frame.turned, labelOf);
  const { sizes } = nodes;
  let { unit } = frame;
  if (known === 0 && reader.nodeCount > 1) {
    const width = middleOf(Float64Array.from({ length: reader.nodeCount }, (_, node) => sizes[node * 2]!));
    unit = Math.min(unit, usualDistance(layout.positions, layout.edges) / (width * ROOM));
  }
  for (let i = 0; i < sizes.length; i++) sizes[i]! *= unit;
  const { edges, hasSteps: edgesHaveSteps } = readEdges(reader, layout, nodes, frame);
  const backdrop = readBackdrop(reader, frame);
  const bounds = boundsOf(layout, sizes, edges.curves, backdrop);
  return { frame: { ...frame, unit }, ...nodes, ...edges, hasSteps: hasSteps || edgesHaveSteps, backdrop, bounds };
}
