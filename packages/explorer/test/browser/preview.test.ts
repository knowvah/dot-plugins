import { mkdir, readdir, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { agseterrf, encodeBytes, parse, render } from '@knowvah/dot-engine';
import * as esbuild from 'esbuild';
import type { Browser, Page } from 'playwright';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { launchBrowser, missingBrowser } from '../helpers/browser.js';
import { FAILURES_DIR } from '../helpers/compare-images.js';
import { dataUri, svgOf, twoColorPng } from '../helpers/images.js';
import { MAX_DIFFERENT } from '../helpers/max-different.js';

const TIMEOUT_MS = 60_000;
/** A folder of Graphviz's sample files, such as `graphs` in its source. They are not in this repo. */
const SAMPLES_DIR = process.env['DOT_EXPLORER_SAMPLES_DIR'];

const SHAPES = String.raw`digraph {
  a [style="dashed,bold", fontname=Helvetica, label="H\lb"]; b [style=dotted, fontname="Courier-Bold", fontsize=20];
  c [style="filled,setlinewidth(3)", fillcolor="red:blue", gradientangle=90]; d [shape=box, style="rounded,filled", color="#ff000080"];
  e [style=radial, fillcolor="0.5 1 1:green"]; h [shape=cylinder, color=purple]; i [shape=box, style=striped, fillcolor="red;0.3:gray"];
  j [style=invis]; k [style=wedged, fillcolor="red:maroon"]; l [shape=doubleoctagon, width=2, style=radial, fillcolor="red:blue", gradientangle=30];
  a -> b [style=dashed, label="x  y", arrowhead=odiamond]; c -> d [style=tapered, penwidth=7]; e -> h [color="red:blue"];
  b -> c [arrowhead=none, style=bold]; i -> i; d -> k [dir=both, arrowtail=crow, color=green, headlabel=head, taillabel=tail]
}`;
const TEXT = `digraph {
  node [fontsize=30]; a [label=<<b>B</b><i>i</i><u>nu</u><sub>sub</sub><sup>sup</sup><s>strike</s><o>over</o>>];
  b [label=<<font face="Helvetica" color="green"><sub>s</sub><sup>p</sup><s>k</s><o>o</o></font>>];
  c [shape=plain, label=<<table bgcolor="gray"><tr><td border="3">1</td><td rowspan="2" align="right">2</td></tr><tr><td>3</td></tr></table>>]
}`;
const LAYERS = 'digraph { splines=line; node [style=filled, fillcolor=white, pos="0,0!"]; layout=neato; a; b [pos="0.5,0!"]; c [pos="1.5,0!"]; a -> c; c -> b }';

const clusters = (attributes = '') => `digraph {
  ${attributes}
  bgcolor=lightyellow; label="The page"; labelloc=t; color=green;
  subgraph cluster_a { label=outer; style=dashed; penwidth=3; subgraph cluster_b { label=<<b>inner</b>>; style=filled; fillcolor=gray; b } a }
  subgraph cluster_c { style="rounded,filled"; fillcolor="red:blue"; gradientangle=45; c }
  subgraph { d } a -> b; a -> c; c -> d [label=out]
}`;

/** The same picture twice: a repeated PNG and an SVG, each with something under and over it. */
function sprites(isTurned: boolean) {
  const [png, icon] = [dataUri('image/png', twoColorPng(32)), dataUri('image/svg+xml', Buffer.from(svgOf('<path fill="green" d="M0 0H20L0 10z"/>')))];
  const xdot = `digraph { graph [xdotversion=1.7, bb="0,0,200,100", rotate=${isTurned ? 90 : 0}, _image_0_="${png}", _image_1_="${icon}"]
    a [pos="50,50", width=1, height=1, _draw_="C 5 -#ccc P 4 10 10 90 10 90 90 10 90 I 20 20 60 60 9 -_image_0_ C 5 -#0a0 E 50 50 8 8 "]
    b [pos="150,50", width=1, height=1, _draw_="I 110 60 80 40 9 -_image_1_ I 120 10 30 30 9 -_image_0_ I 160 10 9 9 5 -x.png "] }`;
  const image = (uri: string, x: number, y: number, width: number, height: number) =>
    `<image href="${uri}" x="${x}" y="${-y - height}" width="${width}" height="${height}"/>`;
  const [size, transform] = isTurned ? ['100 200', 'rotate(-90) translate(-200 100)'] : ['200 100', 'rotate(0) translate(0 100)'];
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${size}"><g class="graph" transform="scale(1 1) ${transform}">
    <path fill="#ccc" stroke="#000" d="M10-10H90V-90H10z"/>${image(png, 20, 20, 60, 60)}<circle fill="#0a0" stroke="#000" cx="50" cy="-50" r="8"/>
    ${image(icon, 110, 60, 80, 40)}${image(png, 120, 10, 30, 30)}</g></svg>`;
  return { xdot, svg };
}

const draw = (source: string | Uint8Array, format: 'svg' | 'xdot') => Buffer.from(encodeBytes(render(parse(source), format))).toString();

const skip = missingBrowser;
let browser: Browser;
let page: Page;
beforeAll(async () => {
  if (skip) return;
  // It warns about fonts it has no measurements for.
  agseterrf(() => 0);
  const entryPoints = [fileURLToPath(new URL('../helpers/preview-page.ts', import.meta.url))];
  const [launched, built] = await Promise.all([launchBrowser(), esbuild.build({ entryPoints, bundle: true, write: false, format: 'iife' })]);
  browser = launched;
  page = await browser.newPage();
  await page.addScriptTag({ content: built.outputFiles[0]!.text });
}, TIMEOUT_MS);
afterAll(() => browser?.close(), TIMEOUT_MS);

async function compare(name: string, source: string | Uint8Array): Promise<number> {
  const { different, picture } = await page.evaluate(
    ([xdot, svg]) => window.compareWithPreview(xdot!, svg!), [draw(source, 'xdot'), draw(source, 'svg')],
  );
  if (different > MAX_DIFFERENT) {
    await mkdir(FAILURES_DIR, { recursive: true });
    await writeFile(join(FAILURES_DIR, `preview-${name}.png`), Buffer.from(picture.split(',')[1]!, 'base64'));
  }
  return different;
}

describe.skipIf(skip)('looks like the SVG preview', () => {
  it.each([['shapes', SHAPES], ['text', TEXT], ['layers', LAYERS], ['clusters', clusters()], ['turned', clusters('rotate=90')]])('%s', { timeout: TIMEOUT_MS }, async (name, source) => {
    expect(await compare(name, source)).toBeLessThan(MAX_DIFFERENT);
  });

  it.each([['images', false], ['images on a turned page', true]])('%s', { timeout: TIMEOUT_MS }, async (name, isTurned) => {
    const { xdot, svg } = sprites(isTurned);
    const { different } = await page.evaluate(([a, b]) => window.compareWithPreview(a!, b!), [xdot, svg]);
    expect(different, name).toBeLessThan(MAX_DIFFERENT);
    // Without the images it must not look the same.
    const without = await page.evaluate(([a, b]) => window.compareWithPreview(a!, b!), [xdot.replaceAll('_image_', '_no_'), svg]);
    expect(without.different).toBeGreaterThan(MAX_DIFFERENT * 10);
  });

  it('would notice a difference', { timeout: TIMEOUT_MS }, async () => {
    const [xdot, svg] = ['red', 'blue'].map((color, i) => draw(`graph { a [color=${color}] }`, i === 0 ? 'xdot' : 'svg'));
    const { different } = await page.evaluate(([a, b]) => window.compareWithPreview(a!, b!), [xdot, svg]);
    expect(different).toBeGreaterThan(MAX_DIFFERENT * 10);
  });

  it.skipIf(!SAMPLES_DIR)('every sample file of Graphviz', { timeout: 5 * TIMEOUT_MS }, async () => {
    const files = (await readdir(SAMPLES_DIR!, { recursive: true })).filter((file) => file.endsWith('.gv'));
    const unlike: string[] = [];
    for (const file of files) {
      const source = await readFile(join(SAMPLES_DIR!, file));
      const different = await compare(file.replaceAll(/\W/g, '-'), source);
      if (different > MAX_DIFFERENT) unlike.push(`${file}: ${(different * 100).toFixed(1)}%`);
    }
    expect(files.length).toBeGreaterThan(50);
    expect(unlike).toEqual([]);
  });
});
