import { FONT_FLAG } from './xdot.js';

/** PostScript families, and what the preview shows them in. It tells their styles apart by the end of the name. */
const POSTSCRIPT: readonly [name: RegExp, family: string][] = [
  [/^times-/i, 'Times,serif'],
  [/^helvetica(-|$)/i, 'Helvetica,sans-serif'],
  [/^courier(-|$)/i, 'Courier,monospace'],
  [/^avantgarde-/i, '"URW Gothic L",sans-serif'],
  [/^bookman-/i, '"URW Bookman L",serif'],
  [/^newcenturyschlbk-/i, '"Century Schoolbook L",serif'],
  [/^palatino-/i, '"Palatino Linotype",serif'],
  [/^zapfchancery-/i, '"URW Chancery L",serif'],
  [/^zapfdingbats$/i, 'Dingbats,fantasy'],
  [/^symbol$/i, 'Symbol,fantasy'],
];
const STYLED = /^[a-z]+(-narrow)?(-(roman|book|light|medium|demi|bold)?(italic|oblique)?)?$/i;
const GENERIC = new Set(['serif', 'sans-serif', 'monospace', 'cursive', 'fantasy', 'system-ui']);
const FALLBACK = 'serif';

/** Quoted, so that nothing in a name from the file can be read as anything but a name. */
function quoted(names: string): string {
  const families = names.split(',').map((name) => name.replace(/["'\\\p{Cc}]/gu, '').trim()).filter(Boolean);
  return families.map((name) => (GENERIC.has(name.toLowerCase()) ? name : `"${name}"`)).join(',') || FALLBACK;
}

/** A font from the file as a CSS `font`, the same as the preview uses. `bits` are `FONT_FLAG`s. */
export function cssFont(name: string, size: number, bits: number): string {
  const known = STYLED.test(name) ? POSTSCRIPT.find(([pattern]) => pattern.test(name)) : undefined;
  const isItalic = (bits & FONT_FLAG.italic) !== 0 || (known && /(italic|oblique)$/i.test(name));
  const isBold = (bits & FONT_FLAG.bold) !== 0 || (known && /-bold/i.test(name));
  const isNarrow = known && /-narrow/i.test(name);
  const style = `${isItalic ? 'italic ' : ''}${isBold ? 'bold ' : ''}${isNarrow ? 'condensed ' : ''}`;
  return `${style}${size}px ${known ? known[1] : quoted(name)}`;
}
