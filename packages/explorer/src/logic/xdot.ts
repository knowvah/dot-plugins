/** Reads Graphviz's `xdot` drawing steps, such as the `_draw_` of a node. The text comes from the file, so nothing in it is trusted. */

/** The numbers are in points, y up. Gradients run between two points, or two circles. */
export interface Gradient {
  kind: 'linear' | 'radial';
  /** x, y for each end, followed by a radius if radial. */
  from: number[];
  to: number[];
  stops: { at: number; color: string }[];
}
export type Paint = string | Gradient;

export type DrawStep =
  | { op: 'oval'; filled: boolean; x: number; y: number; rx: number; ry: number }
  /** `points` holds x, y pairs. */
  | { op: 'polygon' | 'curve'; filled: boolean; points: number[] }
  | { op: 'line'; points: number[] }
  /** `x` is the left, middle or right of the text for an `align` of -1, 0 or 1. `width` is what the layout reserved. */
  | { op: 'text'; x: number; y: number; align: number; width: number; text: string }
  | { op: 'fill' | 'pen'; paint: Paint }
  | { op: 'font'; size: number; name: string }
  /** Bits of `FONT_FLAG`. */
  | { op: 'flags'; bits: number }
  | { op: 'style'; style: string }
  /** `x`, `y` is the lower left corner. The name comes from the file: never load what it says, only look it up. */
  | { op: 'image'; x: number; y: number; width: number; height: number; name: string }
  /** Never from a file: moves the rest of the list, in points. Comes first. */
  | { op: 'move'; dx: number; dy: number };

/** Lists of steps in drawing order. Each list starts with a new pen. */
export type Drawing = readonly (readonly DrawStep[])[];

export const FONT_FLAG = { bold: 1, italic: 2, underline: 4, superscript: 8, subscript: 16, strike: 32, overline: 64 } as const;

/** Stops the reading of one attribute. What was read before it still counts. */
class Malformed extends Error {}

const utf8Length = (codePoint: number) => (codePoint < 0x80 ? 1 : codePoint < 0x800 ? 2 : codePoint < 0x10000 ? 3 : 4);

function createReader(source: string) {
  const token = /\s*(\S+)/y;
  let at = 0;
  const next = (): string | undefined => {
    token.lastIndex = at;
    const match = token.exec(source);
    if (!match) return undefined;
    at = token.lastIndex;
    return match[1]!;
  };
  const number = (): number => {
    // A gradient's closing bracket may touch its last value, but never a number.
    const value = Number(next() ?? NaN);
    if (!Number.isFinite(value)) throw new Malformed();
    return value;
  };
  const numbers = (count: number) => Array.from({ length: count }, number);
  return {
    next,
    number,
    numbers,
    /** A count, then that many x, y pairs. The count is not trusted: reading stops where the numbers do. */
    points(): number[] {
      const values: number[] = [];
      for (let left = number(); left > 0; left--) values.push(number(), number());
      return values;
    },
    /**
     * `5 -hello`: a length in UTF-8 bytes, a dash, and the text, which may contain anything.
     * A backslash is written twice but counted once.
     */
    text(): string {
      let bytes = number();
      const start = source.indexOf('-', at) + 1;
      if (start === 0 || source.slice(at, start - 1).trim() !== '') throw new Malformed();
      at = start;
      let text = '';
      while (bytes > 0 && at < source.length) {
        const character = String.fromCodePoint(source.codePointAt(at)!);
        text += character;
        bytes -= utf8Length(character.codePointAt(0)!);
        at += source.startsWith('\\\\', at) ? 2 : character.length;
      }
      return text;
    },
  };
}
type Reader = ReturnType<typeof createReader>;

/** `[x0 y0 x1 y1 count at color ...]`, or with round brackets and a radius after each point. */
function readGradient(text: string): Gradient {
  const kind = text[0] === '[' ? 'linear' : 'radial';
  const reader = createReader(text.slice(1));
  const perEnd = kind === 'linear' ? 2 : 3;
  const [from, to] = [reader.numbers(perEnd), reader.numbers(perEnd)];
  const stops: Gradient['stops'] = [];
  for (let left = reader.number(); left > 0; left--) stops.push({ at: reader.number(), color: reader.text() });
  return { kind, from, to, stops };
}
const readPaint = (text: string): Paint => (text[0] === '[' || text[0] === '(' ? readGradient(text) : text);

function readOval(reader: Reader, filled: boolean): DrawStep {
  const [x, y, rx, ry] = reader.numbers(4) as [number, number, number, number];
  return { op: 'oval', filled, x, y, rx, ry };
}
function readText(reader: Reader): DrawStep {
  const [x, y, align, width] = reader.numbers(4) as [number, number, number, number];
  return { op: 'text', x, y, align: Math.sign(align), width, text: reader.text() };
}
function readImage(reader: Reader): DrawStep {
  const [x, y, width, height] = reader.numbers(4) as [number, number, number, number];
  return { op: 'image', x, y, width, height, name: reader.text() };
}

/** Capitals are filled shapes, except that a filled curve is a small `b`. */
const READERS: Record<string, (reader: Reader) => DrawStep> = {
  E: (reader) => readOval(reader, true),
  e: (reader) => readOval(reader, false),
  P: (reader) => ({ op: 'polygon', filled: true, points: reader.points() }),
  p: (reader) => ({ op: 'polygon', filled: false, points: reader.points() }),
  b: (reader) => ({ op: 'curve', filled: true, points: reader.points() }),
  B: (reader) => ({ op: 'curve', filled: false, points: reader.points() }),
  L: (reader) => ({ op: 'line', points: reader.points() }),
  T: readText,
  C: (reader) => ({ op: 'fill', paint: readPaint(reader.text()) }),
  c: (reader) => ({ op: 'pen', paint: readPaint(reader.text()) }),
  F: (reader) => ({ op: 'font', size: reader.number(), name: reader.text() }),
  t: (reader) => ({ op: 'flags', bits: reader.number() }),
  S: (reader) => ({ op: 'style', style: reader.text() }),
  I: readImage,
};

/** Every step up to the first that makes no sense. */
export function parseXdot(source: string): DrawStep[] {
  const reader = createReader(source);
  const steps: DrawStep[] = [];
  try {
    for (let op = reader.next(); op !== undefined; op = reader.next()) {
      const read = Object.hasOwn(READERS, op) ? READERS[op] : undefined;
      if (!read) break;
      steps.push(read(reader));
    }
  } catch (error) {
    if (!(error instanceof Malformed)) throw error;
  }
  return steps;
}
