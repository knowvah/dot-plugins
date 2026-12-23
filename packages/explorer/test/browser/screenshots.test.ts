import type { Page } from 'playwright';
import { expect } from 'vitest';
import { browserTests, chooseFile, goToMatch, openGraph, pressKeys, REMOTE_BROWSER, searchFor, settle, waitForFocus, waitForStatus } from '../helpers/browser.js';
import { checkBaseline, compareImages, MAX_CHANGED_PIXELS } from '../helpers/compare-images.js';
import { generateMesh, generateTree } from '../helpers/generate.js';

/** Fonts and rasterising differ between systems, so the baselines are for Linux only. */
const canCompare = process.platform === 'linux' || REMOTE_BROWSER !== undefined;
const update = process.env['EXPLORER_UPDATE_BASELINES'] === '1';

const test = browserTests();
const screenshotTest = browserTests({ skip: canCompare ? undefined : 'baselines are for Linux: run pnpm baselines --check' });

const stageImage = (page: Page) => page.locator('#stage').screenshot();

screenshotTest('draws a whole graph', async ({ page }) => {
  await openGraph(page, generateMesh(400, 1));
  await checkBaseline('whole-graph', await stageImage(page), update);
});

screenshotTest('draws labels when zoomed in', async ({ page }) => {
  await openGraph(page, generateTree(60, 1));
  await pressKeys(page, '+', 3);
  await checkBaseline('labels', await stageImage(page), update);
});

screenshotTest('draws arrowheads on a directed graph', async ({ page }) => {
  await openGraph(page, `digraph {
    a [pos="0,0"]; b [pos="100,80"]; c [pos="200,0"]; d [pos="100,-80"];
    a -> b -> c -> d -> a; a -> c; d -> b
  }`);
  await checkBaseline('arrowheads', await stageImage(page), update);
});

screenshotTest('draws matches, the selected node and its details', async ({ page }) => {
  await openGraph(page, generateTree(400, 1));
  await searchFor(page, 'host 1');
  await goToMatch(page, 'n1');
  await checkBaseline('search', await stageImage(page), update);
});

screenshotTest('draws a selected edge', async ({ page }) => {
  await openGraph(page, 'digraph { a [pos="0,0"]; b [pos="100,80"]; c [pos="200,0"]; a -> b -> c; a -> c [weight=3] }');
  const { x, y, width, height } = (await page.locator('#stage').boundingBox())!;
  // The bottom edge, 40 points below the middle. With its nodes of 54 points, the graph is 254 points wide and fills 90% of the width.
  await page.mouse.click(x + width / 2, y + height / 2 + (0.9 * width * 40) / 254);
  await page.locator('#stage h2', { hasText: 'a → c' }).waitFor();
  await settle(page);
  await checkBaseline('selected-edge', await stageImage(page), update);
});

screenshotTest('draws clusters and the background of a page on its side', async ({ page }) => {
  await openGraph(page, `digraph {
    graph [xdotversion=1.7, rotate=90, bb="0,0,200,100", _draw_="c 7 -#ffffe0 C 7 -#ffffe0 P 4 0 0 0 100 200 100 200 0 "];
    subgraph cluster_a {
      graph [bb="10,10,110,90", _draw_="c 7 -#0000ff C 7 -#add8e6 P 4 10 10 10 90 110 90 110 10 ", _ldraw_="F 14 5 -Times c 7 -#000000 T 60 74 0 30 5 -outer "];
      a [pos="60,40", width=0.75, height=0.5, _draw_="c 7 -#000000 e 60 40 27 18 "];
    }
    b [pos="160,40", width=0.75, height=0.5, _draw_="c 7 -#000000 e 160 40 27 18 "];
    a -> b [pos="e,133,40 87,40 100,40 115,40 125,40", _draw_="c 7 -#000000 B 4 87 40 100 40 115 40 125 40 "]
  }`);
  await checkBaseline('clusters', await stageImage(page), update);
});

screenshotTest('draws the graph around one node', async ({ page }) => {
  await openGraph(page, generateMesh(2000, 1));
  await page.getByRole('button', { name: 'Focus' }).click();
  await waitForFocus(page, true);
  await checkBaseline('focus', await stageImage(page), update);
});

screenshotTest('explains what to do when a graph has no positions', async ({ page }) => {
  await chooseFile(page, 'graph { a -- b }');
  await waitForStatus(page, 'needs-layout');
  await checkBaseline('no-positions', await stageImage(page), update);
});

test('would notice one node that moved by a few pixels', async ({ page }) => {
  // The outer nodes fix the view, so only the middle one moves. The stage shows about 6 pixels per point.
  const graph = (x: number) => `graph { a [pos="0,0"]; b [pos="100,100"]; c [pos="${x},50"] }`;
  await openGraph(page, graph(50));
  const before = await stageImage(page);
  await openGraph(page, graph(50));
  expect(compareImages(await stageImage(page), before).changed).toBe(0);
  await openGraph(page, graph(51));
  expect(compareImages(await stageImage(page), before).changed).toBeGreaterThan(MAX_CHANGED_PIXELS);
});
