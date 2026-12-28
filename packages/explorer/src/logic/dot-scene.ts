import type { SceneData } from '../data/extract.js';
import type { Dots } from '../data/focus.js';
import type { Frame } from '../data/geometry.js';
import { ARROW_AT, arrowhead } from './arrow.js';
import type { Bounds, Point } from './camera.js';
import { OUTLINE } from './outline.js';
import type { Drawing, DrawStep } from './xdot.js';

/** Merged nodes and the lines between dots have no color of their own in the file. */
const MERGED = { fill: [160, 184, 212, 255], line: [70, 96, 128, 255] } as const;
const EDGE = [128, 128, 128, 255] as const;
const NUMBERS_PER_CURVE = 8;

const css = (color: readonly number[]) => `#${color.map((value) => value.toString(16).padStart(2, '0')).join('')}`;
const [EDGE_PEN, EDGE_FILL, MERGED_FILL, MERGED_PEN]: DrawStep[] = [
  { op: 'pen', paint: css(EDGE) }, { op: 'fill', paint: css(EDGE) }, { op: 'fill', paint: css(MERGED.fill) }, { op: 'pen', paint: css(MERGED.line) },
];

function repeated(color: readonly number[], count: number): Uint8ClampedArray {
  const colors = new Uint8ClampedArray(count * 4);
  for (let i = 0; i < count; i++) colors.set(color, i * 4);
  return colors;
}

/** The part of the way from the middle of a dot to another at which the line leaves the dot. */
function exitAt(outline: number, rx: number, ry: number, dx: number, dy: number): number {
  if (rx === 0 || ry === 0) return 0;
  return outline === OUTLINE.oval ? 1 / Math.hypot(dx / rx, dy / ry) : 1 / Math.max(Math.abs(dx) / rx, Math.abs(dy) / ry);
}

type Placement = Pick<Dots, 'positions' | 'sizes'>;

/** A straight line per edge, from outline to outline. Where dots overlap there is a point, which is not drawn. */
function linesBetween(edges: Uint32Array, { positions, sizes }: Placement, outlines: Uint8Array): Float32Array {
  const lines = new Float32Array((edges.length / 2) * NUMBERS_PER_CURVE);
  for (let i = 0; i < edges.length; i += 2) {
    const [a, b] = [edges[i]! * 2, edges[i + 1]! * 2];
    const [x, y] = [positions[a]!, positions[a + 1]!];
    const [dx, dy] = [positions[b]! - x, positions[b + 1]! - y];
    const from = exitAt(outlines[a / 2]!, sizes[a]! / 2, sizes[a + 1]! / 2, dx, dy);
    const to = 1 - exitAt(outlines[b / 2]!, sizes[b]! / 2, sizes[b + 1]! / 2, dx, dy);
    const isHidden = !(from < to);
    const at = i * (NUMBERS_PER_CURVE / 2);
    for (let point = 0; point < 4; point++) {
      const part = isHidden ? 0 : from + ((to - from) * point) / 3;
      lines[at + point * 2] = x + dx * part;
      lines[at + point * 2 + 1] = y + dy * part;
    }
  }
  return lines;
}

/** Merged dots have no text, because none of their nodes stands for the others. */
function labelsOf({ labels: { text, offsets } }: SceneData, { counts, nodes }: Dots): SceneData['labels'] {
  const texts = Array.from(nodes, (node, dot) => (counts[dot] === 1 ? text.slice(offsets[node], offsets[node + 1]) : ''));
  const starts = new Uint32Array(texts.length + 1);
  texts.forEach((each, i) => (starts[i + 1] = starts[i]! + each.length));
  return { text: texts.join(''), offsets: starts };
}

function looksOf({ geometry }: SceneData, { counts, nodes }: Dots) {
  const outlines = new Uint8Array(nodes.length).fill(OUTLINE.oval);
  const nodeFills = repeated(MERGED.fill, nodes.length);
  const nodeLines = repeated(MERGED.line, nodes.length);
  nodes.forEach((node, dot) => {
    if (counts[dot] !== 1) return;
    outlines[dot] = geometry.outlines[node]!;
    nodeFills.set(geometry.nodeFills.subarray(node * 4, node * 4 + 4), dot * 4);
    nodeLines.set(geometry.nodeLines.subarray(node * 4, node * 4 + 4), dot * 4);
  });
  return { outlines, nodeFills, nodeLines };
}

/**
 * A scene with a node for every dot, so that it can be shown like a graph from a file.
 * Returns how it looks with the dots at any place.
 */
export function createDotScene(source: SceneData, dots: Dots, bounds: Bounds): (placement: Placement) => SceneData {
  const { edges, nodes: { length: nodeCount } } = dots;
  const edgeCount = edges.length / 2;
  const looks = looksOf(source, dots);
  const fixed = { nodeCount, edgeCount, directed: false, edges, labels: labelsOf(source, dots) };
  const curveStarts = Uint32Array.from({ length: edgeCount + 1 }, (_, i) => i);
  const edgeLines = repeated(EDGE, edgeCount);
  const { frame, hasSteps, images } = source.geometry;
  return ({ positions, sizes }) => ({
    ...fixed, positions,
    geometry: {
      ...looks, frame, hasSteps, bounds, sizes, curveStarts, edgeLines, images, backdrop: [],
      curves: linesBetween(edges, { positions, sizes }, looks.outlines),
    },
  });
}

/** From the scene to points of the file. The opposite of what `Frame` says. */
const toFile = ({ unit, left, bottom, turned }: Frame, x: number, y: number): Point =>
  turned ? { x: (y - bottom) / unit, y: (left - x) / unit } : { x: (x - left) / unit, y: (y - bottom) / unit };

export interface DotPainter {
  edgeSteps(scene: SceneData, edge: number): DrawStep[];
  /** `stepsOf` gives a node's lists of steps, as in the file. */
  dotSteps(scene: SceneData, dot: number, stepsOf: (node: number) => readonly (readonly DrawStep[])[]): Drawing;
}

/** Draws dots exactly: a single node as in the file, but in its new place. */
export function createDotPainter({ positions: homes, geometry: { frame } }: SceneData, { counts, nodes, arrows }: Dots): DotPainter {
  const pointAt = (values: Float32Array, i: number) => toFile(frame, values[i * 2]!, values[i * 2 + 1]!);
  return {
    edgeSteps({ geometry: { curves } }, edge) {
      const [from, to] = [pointAt(curves, edge * 4), pointAt(curves, edge * 4 + 3)];
      const headAt = (end: number, back: Point, tip: Point) => (arrows[edge]! & end ? arrowhead([back.x, back.y, tip.x, tip.y]) : []);
      return [
        EDGE_PEN!, EDGE_FILL!, { op: 'line', points: [from.x, from.y, to.x, to.y] },
        ...headAt(ARROW_AT.start, to, from), ...headAt(ARROW_AT.end, from, to),
      ];
    },
    dotSteps({ positions, geometry: { sizes } }, dot, stepsOf) {
      const { x, y } = pointAt(positions, dot);
      if (counts[dot] !== 1) {
        const r = sizes[dot * 2]! / 2 / frame.unit;
        return [[MERGED_FILL!, MERGED_PEN!, { op: 'oval', filled: true, x, y, rx: r, ry: r }]];
      }
      const home = pointAt(homes, nodes[dot]!);
      const move: DrawStep = { op: 'move', dx: x - home.x, dy: y - home.y };
      return stepsOf(nodes[dot]!).map((steps) => [move, ...steps]);
    },
  };
}

/** Part of the way from one list of numbers to another. */
export const mix = (from: Float32Array, to: Float32Array, part: number): Float32Array =>
  from.map((value, i) => value + (to[i]! - value) * part);

/** The dots that hold these nodes, each once, in ascending order. */
export const dotsOf = (nodes: Uint32Array, dotOf: Uint32Array): Uint32Array =>
  Uint32Array.from(new Set(nodes.map((node) => dotOf[node]!))).sort();
