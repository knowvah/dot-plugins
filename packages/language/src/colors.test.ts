import { renderSvg } from '@knowvah/dot-engine';
import { describe, expect, it } from 'vitest';
import { cases } from '../test/helpers/fixtures.js';
import { colorOf, colorsIn, colorText, type ColorEntry } from './colors.js';
import { buildModel } from './model.js';
import { table, type Rgba } from './table.js';

/** The colours of `text` as `"the text of the range"=r,g,b,a`. */
function found(text: string): string[] {
  return colorsIn(buildModel(text)).map(({ start, end, rgba }) => `${text.slice(start, end)}=${rgba.join(',')}`);
}

/** `[one colour, its r,g,b,a or null]` */
const COLOR_CASES: [text: string, expected: string | null][] = [
  ['red', '255,0,0,255'],
  ['RED', '255,0,0,255'],
  ['crimson', '220,20,60,255'],
  ['gray50', '127,127,127,255'],
  ['transparent', '255,255,254,0'],
  ['purple', '160,32,240,255'],
  ['/x11/purple', '160,32,240,255'],
  ['/svg/purple', '128,0,128,255'],
  ['/SVG/Purple', '128,0,128,255'],
  ['#ff0000', '255,0,0,255'],
  ['#FF0000', '255,0,0,255'],
  ['#ff000080', '255,0,0,128'],
  ['#2e8b57', '46,139,87,255'],
  ['#f80', '255,136,0,255'],
  ['#00000000', '0,0,0,0'],
  ['0.0 1.0 1.0', '255,0,0,255'],
  ['0 0 1', '255,255,255,255'],
  ['0 0 0', '0,0,0,255'],
  ['1 1 1', '255,0,0,255'],
  ['0.6 0.9 0.8', '20,93,204,255'],
  ['0.16,0.5,0.7', '178,174,89,255'],
  ['.6, .5, .3', '38,53,76,255'],
  ['0.3 0.4 1 0.5', '173,255,153,127'],
  ['2 5 9', '255,0,0,255'],
  ['/accent3/1', null],
  ['/svg/nope', null],
  ['/purple', null],
  ['//purple', null],
  ['nope', null],
  ['#12345', null],
  ['0.5 0.5', null],
  ['', null],
];

describe('colorOf', () => {
  it.each(COLOR_CASES)('of %j is %j', (text, expected) => {
    expect(colorOf(text)?.join(',') ?? null).toBe(expected);
  });

  it('reads every name of the two lists', () => {
    for (const [name, rgba] of Object.entries(table.colors.x11)) expect(colorOf(name.toUpperCase())).toEqual(rgba);
    for (const [name, rgba] of Object.entries(table.colors.svg)) expect(colorOf(`/svg/${name}`)).toEqual(rgba);
  });
});

/** `[text, its colours]` */
const IN_TEXT_CASES: [text: string, expected: string[]][] = [
  ['digraph { a [color=red] }', ['red=255,0,0,255']],
  ['digraph { a [color="red"] }', ['red=255,0,0,255']],
  ['digraph { a [color="red:blue;0.5"] }', ['red=255,0,0,255', 'blue=0,0,255,255']],
  ['digraph { a [color=" red ; 0.3 : #00ff00 "] }', ['red=255,0,0,255', '#00ff00=0,255,0,255']],
  ['digraph { a [fillcolor="0.0 1.0 1.0:/svg/purple"] }', ['0.0 1.0 1.0=255,0,0,255', '/svg/purple=128,0,128,255']],
  ['digraph { bgcolor=transparent; a [fontcolor="#ff000080"] }', ['transparent=255,255,254,0', '#ff000080=255,0,0,128']],
  ['digraph { subgraph cluster_a { pencolor=navy } a -> b [labelfontcolor=gold] }', ['navy=0,0,128,255', 'gold=255,215,0,255']],
  ['digraph { a [color="red:nope:/accent3/1:blue"] }', ['red=255,0,0,255', 'blue=0,0,255,255']],
  ['digraph { a [color="red', ['red=255,0,0,255']],
  ['digraph { a [color="red] }', []],
  ['digraph { a [color=red\n b [color=blue] }', ['red=255,0,0,255', 'blue=0,0,255,255']],
  ['digraph { a [label=red, shape=red, colorscheme=red, style="red"] }', []],
  ['digraph { a [colour=red] }', []],
  ['digraph { a [color=<red>] }', []],
  ['digraph { a [color=""] [color=] [color] }', []],
  ['digraph { a [color="re" + "d"] }', []],
  ['digraph { a [color="red" + ""] }', []],
  ['digraph { a [color="red\\\n"] }', []],
  ['digraph { a [color="\\"red"] }', []],
  ['digraph { a [color=red] } digraph { b [color=blue] }', ['red=255,0,0,255']],
  ['digraph { a [color="é:red"] }', ['red=255,0,0,255']],
];

describe('colorsIn', () => {
  it.each(IN_TEXT_CASES)('of %j are %j', (text, expected) => {
    expect(found(text)).toEqual(expected);
  });

  it('gives each colour of a list its own range, without its weight', () => {
    expect(colorsIn(buildModel('digraph { a [color="red:blue;0.5"] }'))).toEqual([
      { start: 20, end: 23, rgba: [255, 0, 0, 255] },
      { start: 24, end: 28, rgba: [0, 0, 255, 255] },
    ]);
  });

  it('does not resolve a bare name when a colorscheme is set anywhere', () => {
    const text = 'digraph { a [color=red, fillcolor="#00ff00:3:/svg/red"]; node [colorscheme=blues9] }';
    expect(found(text)).toEqual(['#00ff00=0,255,0,255', '/svg/red=255,0,0,255']);
  });
});

describe('colorText', () => {
  it.each<[Rgba, string]>([
    [[255, 0, 0, 255], '#ff0000'],
    [[255, 0, 0, 128], '#ff000080'],
    [[0, 0, 0, 0], '#00000000'],
    [[1, 2, 3, 255], '#010203'],
    [[171, 205, 239, 254], '#abcdeffe'],
  ])('of %j is %s', (rgba, expected) => {
    expect(colorText(rgba)).toBe(expected);
  });

  it('writes what colorOf reads back', () => {
    const rgba: Rgba = [18, 52, 86, 120];
    expect(colorOf(colorText(rgba))).toEqual(rgba);
  });
});

describe('the shared cases', () => {
  const shared = cases<ColorEntry[]>('colors');

  it('are at least 8', () => {
    expect(shared.length).toBeGreaterThanOrEqual(8);
  });

  it.each(shared)('$name', ({ text, expected }) => {
    expect(colorsIn(buildModel(text))).toEqual(expected);
  });
});

const STEPS = [0, 0.125, 0.25, 0.375, 0.5, 0.625, 0.75, 0.875, 1];
const OTHER_FORMS = ['#f80', '#2E8B57', 'gray50', 'blue3', '/svg/purple', '/x11/purple', '.6, .5, .3', '0.16,0.5,0.7', '1 0.333 0.667'];

/** What dot-engine writes as the fill of a node filled with each colour, in the order given. */
function engineFills(colors: readonly string[]): string[] {
  const nodes = colors.map((color, index) => `n${index} [fillcolor="${color}"];`);
  const svg = renderSvg(`digraph { node [style=filled, label=""]; ${nodes.join(' ')} }`, 'dot');
  const fills = new Map<string, string>();
  for (const [, name, fill] of svg.matchAll(/<title>(n\d+)<\/title>\s*<ellipse fill="([^"]+)"/g)) {
    fills.set(name as string, fill as string);
  }
  return colors.map((_, index) => fills.get(`n${index}`) ?? 'missing');
}

describe('agreement with dot-engine', () => {
  it('reads hue, saturation and brightness to the same bytes as the engine draws', () => {
    const colors = STEPS.flatMap((h) => STEPS.flatMap((s) => STEPS.map((v) => `${h} ${s} ${v}`)));
    const ours = colors.map((color) => colorText(colorOf(color) as Rgba));
    expect(colors).toHaveLength(729);
    expect(ours).toEqual(engineFills(colors));
  });

  it('reads the other forms to the same colour', () => {
    const ours = OTHER_FORMS.map((color) => colorText(colorOf(color) as Rgba));
    expect(ours).toEqual(engineFills(OTHER_FORMS));
  });
});
