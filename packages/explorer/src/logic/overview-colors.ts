/** Red, green, blue and opacity, each from 0 to 255. */
export type Rgba = readonly [number, number, number, number];

const BLACK: Rgba = [0, 0, 0, 255];
const CLEAR: Rgba = [0, 0, 0, 0];

/** The color of a step, or the first one of its gradient. */
const colorAfter = (step: string) => new RegExp(String.raw`(?:^|\s)${step} \d+ -(?:[[(][^#]*)?#([\da-fA-F]{8}|[\da-fA-F]{6})(?![\da-fA-F])`);
const LINE = colorAfter('c');
const FILL = colorAfter('C');
const FILLED_SHAPE = /(?:^|\s)[EP] \d/;

function read(pattern: RegExp, steps: string): Rgba | undefined {
  const hex = pattern.exec(steps)?.[1];
  if (!hex) return undefined;
  const part = (at: number) => Number.parseInt(hex.slice(at, at + 2), 16);
  return [part(0), part(2), part(4), hex.length === 8 ? part(6) : 255];
}

/** One color for the line and one for the inside, for drawing something too small to show more. */
export function overviewColors(steps: string): { line: Rgba; fill: Rgba } {
  const fill = FILLED_SHAPE.test(steps) ? read(FILL, steps) : undefined;
  return { line: read(LINE, steps) ?? BLACK, fill: fill ?? CLEAR };
}
