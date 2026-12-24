import type { Page } from 'playwright';
import { expect } from 'vitest';
import { browserTests, openGraph, waitForFocus } from '../helpers/browser.js';
import { compareImages } from '../helpers/compare-images.js';

const test = browserTests();
const GRAPH = `graph { bgcolor=lightyellow; ${Array.from({ length: 12 }, (_, i) =>
  `n${i} [pos="${i * 100},${(i % 3) * 100}"];${i > 0 ? ` n${i - 1} -- n${i};` : ''}`).join(' ')} }`;

const button = (page: Page) => page.getByRole('button', { name: 'Focus' });
/** What is drawn, without the panels over it. */
const pictureOf = (page: Page) => page.locator('#stage').screenshot({ mask: [page.locator('#stage [role="group"]')] });

test('shows the graph around a node and back, with the button and the key', async ({ page }) => {
  await openGraph(page, GRAPH);
  await page.mouse.move(0, 0);
  const before = await pictureOf(page);
  await button(page).click();
  await waitForFocus(page, true);
  const focused = await pictureOf(page);
  expect(compareImages(focused, before).changed).toBeGreaterThan(5_000);
  await page.focus('#stage [tabindex="0"]');
  await page.keyboard.press('f');
  await waitForFocus(page, false);
  await page.evaluate(() => (document.activeElement as HTMLElement).blur());
  expect(compareImages(await pictureOf(page), before).changed).toBe(0);
});

test('brings back the same picture of a focus after losing the WebGL context', async ({ page }) => {
  await openGraph(page, GRAPH);
  await button(page).click();
  await waitForFocus(page, true);
  const before = await pictureOf(page);
  await page.evaluate(() => {
    const canvas = document.querySelector<HTMLCanvasElement>('#stage canvas:not([data-layer])')!;
    canvas.dataset['lost'] = 'true';
    canvas.getContext('webgl2')!.getExtension('WEBGL_lose_context')!.loseContext();
  });
  await page.waitForSelector('#stage canvas:not([data-layer]):not([data-lost])', { state: 'attached' });
  await expect.poll(async () => compareImages(await pictureOf(page), before).changed).toBe(0);
});

test('draws arrowheads around a node of a directed graph', async ({ page }) => {
  const pictures = [];
  for (const source of [GRAPH, GRAPH.replace('graph', 'digraph').replaceAll('--', '->')]) {
    await openGraph(page, source);
    await button(page).click();
    await waitForFocus(page, true);
    await page.mouse.move(0, 0);
    pictures.push(await pictureOf(page));
  }
  // Only the heads differ: some pixels each, for a few edges.
  const { changed } = compareImages(pictures[0]!, pictures[1]!);
  expect(changed).toBeGreaterThan(50);
  expect(changed).toBeLessThan(5_000);
});
