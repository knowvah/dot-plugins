import type { AttributeView, GraphReader } from '@knowvah/dot-engine/api';
import { toWebColors } from '../logic/web-colors.js';

/** Every value of one attribute. Only items that have it take up space. */
export interface Column {
  key: string;
  /** The nodes or edges that have it, in ascending order. */
  items: Uint32Array;
  /** All values joined. Value i is text.slice(offsets[i], offsets[i + 1]) and belongs to items[i]. */
  text: string;
  offsets: Uint32Array;
  /** 1 where the value is HTML. */
  html: Uint8Array;
}

/** What is left of a graph for searching and reading, once the parsed graph has been dropped. */
export interface GraphColumns {
  nodeCount: number;
  names: Column;
  nodes: Column[];
  edges: Column[];
  /** Drawing steps in `xdot`, kept apart because nobody wants to read or search them. In drawing order. */
  nodeDrawings: Column[];
  edgeDrawings: Column[];
}

export interface Attribute {
  key: string;
  value: string;
  html: boolean;
}

/** Collects one column while the graph is read. */
function createCollector(key: string) {
  const items: number[] = [];
  const values: string[] = [];
  const html: number[] = [];
  return {
    add(item: number, value: string, isHtml: boolean) {
      items.push(item);
      values.push(value);
      html.push(Number(isHtml));
    },
    finish(): Column {
      const offsets = new Uint32Array(values.length + 1);
      values.forEach((value, i) => (offsets[i + 1] = offsets[i]! + value.length));
      return { key, items: Uint32Array.from(items), text: values.join(''), offsets, html: Uint8Array.from(html) };
    },
  };
}

function readAttributes(all: Iterable<{ index: number; attributes(): Iterable<AttributeView> }>): Column[] {
  const collectors = new Map<string, ReturnType<typeof createCollector>>();
  for (const item of all) {
    for (const { key, value, html } of item.attributes()) {
      let collector = collectors.get(key);
      if (!collector) collectors.set(key, (collector = createCollector(key)));
      collector.add(item.index, value, html);
    }
  }
  return [...collectors.values()].map((collector) => collector.finish());
}

function readNames(reader: GraphReader): Column {
  const names = createCollector('');
  for (const { index, name } of reader.nodes()) names.add(index, name, false);
  return names.finish();
}

/** Graphviz draws an item's shape or line, then its arrowheads, then its labels. */
const DRAWINGS = ['_draw_', '_hdraw_', '_tdraw_', '_ldraw_', '_hldraw_', '_tldraw_'];

/** What to read, then what to draw. */
function separate(columns: Column[]): [Column[], Column[]] {
  const drawings = DRAWINGS.flatMap((key) => columns.filter((column) => column.key === key));
  return [columns.filter((column) => !drawings.includes(column)), drawings];
}

export function createColumns(reader: GraphReader): GraphColumns {
  const [nodes, nodeDrawings] = separate(readAttributes(reader.nodes()));
  const [edges, edgeDrawings] = separate(readAttributes(reader.edges()));
  return { nodeCount: reader.nodeCount, names: readNames(reader), nodes, edges, nodeDrawings, edgeDrawings };
}

/** Where `item` is in the column, or -1. */
function placeOf(items: Uint32Array, item: number): number {
  let low = 0;
  let high = items.length - 1;
  while (low <= high) {
    const middle = (low + high) >>> 1;
    const found = items[middle]!;
    if (found === item) return middle;
    if (found < item) low = middle + 1;
    else high = middle - 1;
  }
  return -1;
}

const valueAt = ({ text, offsets }: Column, place: number) => text.slice(offsets[place], offsets[place + 1]);

export const nameOf = ({ names }: GraphColumns, node: number): string => valueAt(names, node);

/** Every attribute of one node or edge, as the file has it. */
export function attributesOf(columns: readonly Column[], item: number): Attribute[] {
  return columns.flatMap((column) => {
    const place = placeOf(column.items, item);
    if (place < 0) return [];
    return [{ key: column.key, value: valueAt(column, place), html: column.html[place] === 1 }];
  });
}

/** The drawing steps of each item, in the colors of the preview. An item without any has an empty list. */
export function drawingsOf(drawings: readonly Column[], attributes: readonly Column[], items: Uint32Array): string[][] {
  return Array.from(items, (item) => attributesOf(drawings, item).flatMap(({ value }) =>
    (value === '' ? [] : [toWebColors(value, () => attributesOf(attributes, item))])));
}
