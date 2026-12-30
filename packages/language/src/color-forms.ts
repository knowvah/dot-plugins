/**
 * How a colour is written in DOT, as https://dot-engine.knowvah.com/docs/colors shows it: a name, `#rgb`,
 * `#rrggbb`, `#rrggbbaa`, three numbers for hue, saturation and brightness, or `/scheme/name`. A value can
 * hold several colours with `:` between them, each with a `;weight`. The check for bad colours and the
 * colour swatches both read values through this file, in both editors.
 */
import { table } from './table.js';

/** `scheme` is a colour that names its list (`/svg/red`, `//3`); only that list can say whether it exists. */
export type ColorForm = 'name' | 'hex' | 'hsv' | 'scheme';

/** One colour of a value, without its weight or the white space around it. Offsets count the value's text. */
export interface ColorItem {
  readonly text: string;
  readonly start: number;
  readonly end: number;
}

const LIST_SEPARATOR = ':';
const WEIGHT_SEPARATOR = ';';
const SCHEME_PREFIX = '/';
const BLANK = '[ \\t\\r\\n]';
const LEADING_BLANKS = new RegExp(`^${BLANK}*`);
const TRAILING_BLANKS = new RegExp(`${BLANK}*$`);

const HEX = /^#(?:[0-9a-f]{3}|[0-9a-f]{6}|[0-9a-f]{8})$/i;
/** A number without a sign: `1`, `1.`, `0.5`, `.5`, `1e-1`. No digit can be read in two ways. */
const NUMBER = '(?:\\d+(?:\\.\\d*)?|\\.\\d+)(?:e[+-]?\\d+)?';
/** Three numbers, or four with an opacity, with white space or commas between them. */
const HSV = new RegExp(`^${NUMBER}(?:(?:${BLANK}|,)+${NUMBER}){2,3}$`, 'i');

/** The form of one colour, or null when it is none of them. Letter case is ignored. */
export function colorForm(text: string): ColorForm | null {
  if (text.startsWith(SCHEME_PREFIX)) return 'scheme';
  if (HEX.test(text)) return 'hex';
  if (HSV.test(text)) return 'hsv';
  return Object.hasOwn(table.colors.x11, text.toLowerCase()) ? 'name' : null;
}

/** The colour in `value` from `start`, where one `:`-separated part begins, to `end`. */
function itemIn(value: string, start: number, end: number): ColorItem | null {
  const part = value.slice(start, end);
  const weight = part.indexOf(WEIGHT_SEPARATOR);
  const color = weight < 0 ? part : part.slice(0, weight);
  const leading = (LEADING_BLANKS.exec(color) as RegExpExecArray)[0].length;
  const text = color.slice(leading).replace(TRAILING_BLANKS, '');
  if (text === '') return null;
  return { text, start: start + leading, end: start + leading + text.length };
}

/** The colours of a value, in order. An empty part (`red:`) gives none. */
export function colorItems(value: string): ColorItem[] {
  const items: ColorItem[] = [];
  let start = 0;
  while (start <= value.length) {
    const separator = value.indexOf(LIST_SEPARATOR, start);
    const end = separator < 0 ? value.length : separator;
    const item = itemIn(value, start, end);
    if (item !== null) items.push(item);
    start = end + 1;
  }
  return items;
}
