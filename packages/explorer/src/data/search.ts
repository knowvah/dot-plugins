import type { Column, GraphColumns } from './columns.js';

/** Its numbers would match almost any digit, so only `pos=` searches it. */
const POSITION_KEY = 'pos';

type Folded = Pick<Column, 'text' | 'offsets'>;

/** Greek has two lower-case sigmas, and which one `toLowerCase` picks depends on the next letter. */
const fold = (text: string) => text.toLowerCase().replaceAll('ς', 'σ');

/** A copy to search in, with its case removed. A few letters get longer, and then the offsets move. */
function foldColumn({ text, offsets, items }: Column): Folded {
  const folded = fold(text);
  if (folded.length === text.length) return { text: folded, offsets };
  const values = Array.from(items, (_, i) => fold(text.slice(offsets[i], offsets[i + 1])));
  const moved = new Uint32Array(offsets.length);
  values.forEach((value, i) => (moved[i + 1] = moved[i]! + value.length));
  return { text: values.join(''), offsets: moved };
}

/** Made at the first search, so a graph that is never searched does not pay for them. */
const foldedColumns = new WeakMap<Column, Folded>();
function foldedOf(column: Column): Folded {
  let folded = foldedColumns.get(column);
  if (!folded) foldedColumns.set(column, (folded = foldColumn(column)));
  return folded;
}

/** Marks each item whose value contains `wanted`. One pass over the joined text. */
function markMatches(column: Column, wanted: string, marks: Uint8Array): void {
  const { text, offsets } = foldedOf(column);
  let place = 0;
  let at = text.indexOf(wanted);
  while (at >= 0) {
    while (offsets[place + 1]! <= at) place++;
    const end = offsets[place + 1]!;
    const fits = at + wanted.length <= end;
    if (fits) marks[column.items[place]!] = 1;
    // One match is enough for an item. A match that runs into the next value is not one.
    at = text.indexOf(wanted, fits ? end : at + 1);
  }
}

function markNonEmpty({ items, offsets }: Column, marks: Uint8Array): void {
  items.forEach((item, i) => {
    if (offsets[i + 1]! > offsets[i]!) marks[item] = 1;
  });
}

/** `KEY=value`, if some node has such an attribute. The case of the name does not matter. */
function readFilter({ nodes }: GraphColumns, text: string): { columns: Column[]; wanted: string } | undefined {
  const equals = text.indexOf('=');
  if (equals < 1) return undefined;
  const key = fold(text.slice(0, equals).trim());
  const columns = nodes.filter((column) => fold(column.key) === key);
  return columns.length > 0 ? { columns, wanted: fold(text.slice(equals + 1)) } : undefined;
}

/** The nodes that match, in ascending order. Ignores case. */
export function search(graph: GraphColumns, text: string): Uint32Array {
  if (text === '') return new Uint32Array();
  const marks = new Uint8Array(graph.nodeCount);
  const { columns, wanted } = readFilter(graph, text) ?? {
    columns: [graph.names, ...graph.nodes.filter(({ key }) => key !== POSITION_KEY)],
    wanted: fold(text),
  };
  for (const column of columns) {
    if (wanted === '') markNonEmpty(column, marks);
    else markMatches(column, wanted, marks);
  }
  const found: number[] = [];
  marks.forEach((mark, node) => mark && found.push(node));
  return Uint32Array.from(found);
}
