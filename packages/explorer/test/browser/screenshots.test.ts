import type { Page } from 'playwright';
import { expect } from 'vitest';
import { browserTests, chooseFile, openGraph, pressKeys, REMOTE_BROWSER, waitForStatus } from '../helpers/browser.js';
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
