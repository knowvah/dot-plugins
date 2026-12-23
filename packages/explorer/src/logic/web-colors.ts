/**
 * A few color names mean one thing to Graphviz and another on the web. The SVG preview passes names on, so it
 * shows the web's colors, but `xdot` has Graphviz's. Here they are changed to look like the preview.
 */
const COLORS = [
  { name: 'gr[ae]y', graphviz: '#c0c0c0', web: '#808080' },
  { name: 'green', graphviz: '#00ff00', web: '#008000' },
  { name: 'maroon', graphviz: '#b03060', web: '#800000' },
  { name: 'purple', graphviz: '#a020f0', web: '#800080' },
].map(({ name, graphviz, web }) => ({
  /** Alone, or in a list such as `red;0.3:green`. A name with a scheme, such as `/x11/green`, does not match. */
  inList: new RegExp(`(?:^|:)\\s*${name}\\s*(?:[;:]|$)`, 'i'),
  inHtml: new RegExp(`color\\s*=\\s*["'](?:[^"']*:)?${name}["':;]`, 'i'),
  /** After its length and a dash, as `xdot` writes colors. It may be followed by an opacity. */
  inSteps: new RegExp(`(?<=\\d -)${graphviz}(?=(?:[\\da-f]{2})?(?![\\da-f]))`, 'gi'),
  graphviz,
  web,
}));

const COLOR_KEYS = new Set(['color', 'fillcolor', 'fontcolor', 'bgcolor', 'pencolor']);

/** Attributes that may name a color. */
export const mayNameColor = ({ key, html }: { key: string; html: boolean }): boolean => html || COLOR_KEYS.has(key);

/** `attributes` are those of the item that the steps draw. They are read only if a color may have to change. */
export function toWebColors(steps: string, attributes: () => Iterable<{ key: string; value: string; html: boolean }>): string {
  const candidates = COLORS.filter(({ graphviz }) => steps.includes(graphviz));
  if (candidates.length === 0) return steps;
  const named = [...attributes()].filter(mayNameColor);
  return candidates
    .filter(({ inList, inHtml }) => named.some(({ value, html }) => (html ? inHtml : inList).test(value)))
    .reduce((changed, { inSteps, web }) => changed.replace(inSteps, web), steps);
}
