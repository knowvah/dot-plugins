import type { SceneData } from '../data/extract.js';
import { OUTLINE } from './outline.js';
import type { DrawStep } from './xdot.js';

/** What Graphviz uses unless told otherwise, in points. */
const FONT = { name: 'Times-Roman', size: 14 };
const LINE_HEIGHT = 16.8;
/** From the middle of a line of text down to its baseline. */
const BASELINE = 4.2;
const TEXT_MARGIN = 8;
const ARROW = { length: 10, halfWidth: 3.5 };

/** Text up to a line break, which also says how that line is aligned. The last line has no break. */
const LINE = /((?:[^\\\n]|\\(?![nlr]))*)(\\[nlr]|\n|$)/gs;
const ALIGN: Record<string, number> = { '\\l': -1, '\\r': 1 };

const hex = (colors: Uint8ClampedArray, index: number) =>
  `#${[...colors.subarray(index * 4, index * 4 + 4)].map((value) => value.toString(16).padStart(2, '0')).join('')}`;

function textLines(label: string): { text: string; align: number }[] {
  const lines = [...label.matchAll(LINE)].map(([, text, end]) => ({ text: text!.replace(/\\(.)/g, '$1'), align: ALIGN[end!] ?? 0 }));
  // After the last line, or a break at the very end, the pattern matches once more with nothing.
  return lines.length > 1 && lines.at(-1)!.text === '' ? lines.slice(0, -1) : lines;
}

function labelSteps(label: string, { x, y, width, height }: { x: number; y: number; width: number; height: number }): DrawStep[] {
  // A dot has no room for text.
  if (label === '' || height < LINE_HEIGHT) return [];
  const lines = textLines(label);
  const top = y + ((lines.length - 1) / 2) * LINE_HEIGHT - BASELINE;
  const texts = lines.map(({ text, align }, i): DrawStep => ({
    op: 'text', x: x + align * (width / 2 - TEXT_MARGIN), y: top - i * LINE_HEIGHT, align, width: 0, text,
  }));
  return [{ op: 'font', ...FONT }, { op: 'pen', paint: '#000000' }, ...texts];
}

/** For a file without drawing steps: about what Graphviz would draw for a node. */
export function nodeSteps({ positions, labels, geometry }: SceneData, node: number): DrawStep[] {
  const { sizes, outlines, nodeFills, nodeLines, frame: { unit, left, bottom } } = geometry;
  const [x, y] = [(positions[node * 2]! - left) / unit, (positions[node * 2 + 1]! - bottom) / unit];
  const [width, height] = [sizes[node * 2]! / unit, sizes[node * 2 + 1]! / unit];
  const [rx, ry] = [width / 2, height / 2];
  const shape: DrawStep = outlines[node] === OUTLINE.oval
    ? { op: 'oval', filled: true, x, y, rx, ry }
    : { op: 'polygon', filled: true, points: [x - rx, y - ry, x + rx, y - ry, x + rx, y + ry, x - rx, y + ry] };
  const colors: DrawStep[] = [{ op: 'fill', paint: hex(nodeFills, node) }, { op: 'pen', paint: hex(nodeLines, node) }];
  const label = labels.text.slice(labels.offsets[node], labels.offsets[node + 1]);
  return [...(outlines[node] === OUTLINE.none ? [] : [...colors, shape]), ...labelSteps(label, { x, y, width, height })];
}

/** At the end of a curve, pointing the way it ends. */
function arrowhead(points: number[]): DrawStep[] {
  const [fromX, fromY, x, y] = points.slice(-4) as [number, number, number, number];
  const length = Math.hypot(x - fromX, y - fromY);
  if (length === 0) return [];
  const [dx, dy] = [(x - fromX) / length, (y - fromY) / length];
  const [backX, backY] = [x - dx * ARROW.length, y - dy * ARROW.length];
  const [sideX, sideY] = [-dy * ARROW.halfWidth, dx * ARROW.halfWidth];
  return [{ op: 'polygon', filled: true, points: [x, y, backX + sideX, backY + sideY, backX - sideX, backY - sideY] }];
}

/** The same for an edge. Its curves are drawn one by one, because they may not be connected. */
export function edgeSteps({ directed, geometry }: SceneData, edge: number): DrawStep[] {
  const { curves, curveStarts, edgeLines, frame: { unit, left, bottom } } = geometry;
  const values = curves.subarray(curveStarts[edge]! * 8, curveStarts[edge + 1]! * 8);
  if (values.length === 0) return [];
  const points = Array.from(values, (value, i) => (value - (i % 2 === 0 ? left : bottom)) / unit);
  const color = hex(edgeLines, edge);
  const pieces = Array.from({ length: points.length / 8 }, (_, i): DrawStep =>
    ({ op: 'curve', filled: false, points: points.slice(i * 8, i * 8 + 8) }));
  return [{ op: 'pen', paint: color }, { op: 'fill', paint: color }, ...pieces, ...(directed ? arrowhead(points) : [])];
}
