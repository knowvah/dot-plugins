import type { AttributeView, GraphReader } from '@knowvah/dot-engine/api';
import type { Bounds } from '../logic/camera.js';
import { toWebColors } from '../logic/web-colors.js';
import type { Frame } from './geometry.js';

/** The page or a cluster: what lies behind the nodes and edges. */
export interface BackdropItem {
  /** `xdot` steps: its shape, then its label. */
  steps: string[];
  bounds: Bounds;
}

type Attributes = ReadonlyMap<string, AttributeView>;

const DRAWING = '_draw_';
const LABEL_DRAWING = '_ldraw_';
const BOX = 'bb';
/** Graphviz writes this in every `xdot` file. */
const XDOT_VERSION = 'xdotversion';
/** The last step of the page's background, which covers `bb`. */
const PAGE_SHAPE = /P 4 (?:\S+ ){8}$/;
const POINTS_PER_INCH = 72;
/** In points, around the page. The preview's background covers it too, but the one in the file does not. */
const DEFAULT_MARGIN = 4;
const SIDEWAYS = 90;
const TRUE = /^(true|yes|[1-9]\d*)$/i;

const byKey = (attributes: Iterable<AttributeView>): Attributes =>
  new Map(Array.from(attributes, (attribute) => [attribute.key, attribute]));

/** Whether the picture is turned on its side, a quarter to the left. The steps in the file are not. */
export function isTurned(reader: GraphReader): boolean {
  const page = byKey(reader.attributes());
  if (!page.has(XDOT_VERSION)) return false;
  const [rotate, orientation, landscape] = ['rotate', 'orientation', 'landscape'].map((key) => page.get(key)?.value);
  // The first of these that is set decides, as in Graphviz.
  if (rotate !== undefined) return Number.parseInt(rotate, 10) === SIDEWAYS;
  if (orientation !== undefined) return /^l/i.test(orientation);
  return TRUE.test(landscape ?? '');
}

/** Where a point of the file is on the page, in points. */
export const turn = (x: number, y: number, isTurned: boolean): readonly [number, number] => (isTurned ? [-y, x] : [x, y]);

type Box = readonly [left: number, bottom: number, right: number, top: number];

function boxOf(attributes: Attributes): Box | undefined {
  const numbers = (attributes.get(BOX)?.value ?? '').split(',').map(Number);
  return numbers.length === 4 && numbers.every(Number.isFinite) ? (numbers as unknown as Box) : undefined;
}

/** `pad` is in inches: one number, or one across and one up. */
function marginOf(page: Attributes): readonly [number, number] {
  const [across, up = across] = (page.get('pad')?.value ?? '').split(',').map((text) => Number.parseFloat(text) * POINTS_PER_INCH);
  return across! >= 0 && up! >= 0 ? [across!, up!] : [DEFAULT_MARGIN, DEFAULT_MARGIN];
}

function withMargin(page: Attributes, box: Box | undefined): Attributes {
  const drawing = page.get(DRAWING);
  if (!drawing || !box) return page;
  const [across, up] = marginOf(page);
  const [x1, y1, x2, y2] = [box[0] - across, box[1] - up, box[2] + across, box[3] + up];
  const value = drawing.value.replace(PAGE_SHAPE, `P 4 ${[x1, y1, x1, y2, x2, y2, x2, y1].join(' ')} `);
  return new Map(page).set(DRAWING, { ...drawing, value }).set(BOX, { key: BOX, value: `${x1},${y1},${x2},${y2}`, html: false });
}

function boundsOf([x1, y1, x2, y2]: Box, { unit, left, bottom, turned }: Frame): Bounds {
  const [a, b] = [turn(x1, y1, turned), turn(x2, y2, turned)];
  return {
    minX: Math.min(a[0], b[0]) * unit + left, maxX: Math.max(a[0], b[0]) * unit + left,
    minY: Math.min(a[1], b[1]) * unit + bottom, maxY: Math.max(a[1], b[1]) * unit + bottom,
  };
}

/** `inherited` are the values around it, which a cluster's colors may come from. */
function itemOf(own: Attributes, inherited: Attributes, frame: Frame): BackdropItem | undefined {
  const box = boxOf(own);
  const texts = [DRAWING, LABEL_DRAWING].flatMap((key) => own.get(key)?.value || []);
  if (!box || texts.length === 0) return undefined;
  return { steps: texts.map((text) => toWebColors(text, () => inherited.values())), bounds: boundsOf(box, frame) };
}

/** The page, then its clusters, each after the one that holds it. */
export function readBackdrop(reader: GraphReader, frame: Frame): BackdropItem[] {
  const page = byKey(reader.attributes());
  const items = [itemOf(withMargin(page, boxOf(page)), page, frame)];
  const all: Attributes[] = [];
  for (const subgraph of reader.subgraphs()) {
    const own = byKey(subgraph.attributes());
    const around = subgraph.parent === null ? page : all[subgraph.parent]!;
    const inherited = new Map([...around, ...own]);
    all.push(inherited);
    items.push(itemOf(own, inherited, frame));
  }
  return items.filter((item) => item !== undefined);
}
