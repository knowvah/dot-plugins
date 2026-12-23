import { mkdir, readdir, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { agseterrf, encodeBytes, parse, render } from '@knowvah/dot-engine';
import * as esbuild from 'esbuild';
import type { Browser, Page } from 'playwright';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { launchBrowser, missingBrowser } from '../helpers/browser.js';
import { FAILURES_DIR } from '../helpers/compare-images.js';

const TIMEOUT_MS = 60_000;
/** Of the pixels drawn. Small text is not placed on whole pixels in the same way. */
const MAX_DIFFERENT = 0.005;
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
