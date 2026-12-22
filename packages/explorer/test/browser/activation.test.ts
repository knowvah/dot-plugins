import type { Page } from 'playwright';
import { expect } from 'vitest';
import { browserTests, openGraph, settle } from '../helpers/browser.js';

const GRAPH = 'graph { a [pos="0,0"]; b [pos="100,60"]; a -- b }';
const SWIPE = 200;
const STEP = 20;
const test = browserTests();

/** Opens a graph in a page that is long enough to scroll. */
async function openInLongPage(page: Page, clickToActivate: boolean): Promise<void> {
  await page.evaluate((activate) => {
    if (activate) document.body.dataset['clickToActivate'] = '';
    Object.assign(document.getElementById('stage')!.style, { flex: 'none', height: '400px' });
    const rest = document.createElement('p');
    Object.assign(rest.style, { flex: 'none', height: '3000px' });
    document.body.append(rest);
  }, clickToActivate);
  await openGraph(page, GRAPH);
}

/** What one wheel turn over the graph moves. */
async function turnWheel(page: Page): Promise<{ page: boolean; graph: boolean }> {
  await page.evaluate(() => scrollTo(0, 0));
  await settle(page);
  const picture = () => page.locator('#stage canvas').first().screenshot();
  const before = await picture();
  await page.mouse.move(450, 250);
  await page.mouse.wheel(0, 100);
  await page.waitForTimeout(300); // Scrolling has no event for "nothing happened".
  const scrolled = await page.evaluate(() => scrollY > 0);
  await page.evaluate(() => scrollTo(0, 0));
  await settle(page);
  return { page: scrolled, graph: !before.equals(await picture()) };
}

/** Moves a finger up over the graph. Returns how far the page scrolled, and scrolls it back. */
async function swipe(page: Page): Promise<number> {
  const session = await page.context().newCDPSession(page);
  // One event at a time, because Chromium's ready-made swipe does not scroll on Linux.
  const touch = (type: 'touchStart' | 'touchMove' | 'touchEnd', touchPoints: { x: number; y: number }[]) =>
    session.send('Input.dispatchTouchEvent', { type, touchPoints });
  const finger = (moved: number) => [{ x: 450, y: 350 - moved }];
  await touch('touchStart', finger(0));
  for (let moved = STEP; moved <= SWIPE; moved += STEP) await touch('touchMove', finger(moved));
  // Rest before lifting the finger, or the page glides on.
  await page.waitForTimeout(200);
  await touch('touchMove', finger(SWIPE));
  await touch('touchEnd', []);
  await session.detach();
  await settle(page);
  return page.evaluate(() => {
    const scrolled = scrollY;
    scrollTo(0, 0);
    return scrolled;
  });
}

test('leaves the wheel to the page until the graph is clicked, and after leaving it', async ({ page }) => {
  await openInLongPage(page, true);
  expect(await turnWheel(page)).toEqual({ page: true, graph: false });
  await page.mouse.click(300, 400);
  expect(await turnWheel(page)).toEqual({ page: false, graph: true });
  await page.mouse.click(450, 600);
  expect(await turnWheel(page)).toEqual({ page: true, graph: false });
});

test('leaves swipes to the page until the graph has the focus', async ({ page }) => {
  await openInLongPage(page, true);
  expect(await swipe(page)).toBeGreaterThan(SWIPE / 2);
  await page.mouse.click(300, 400);
  expect(await swipe(page)).toBe(0);
});

test('always takes the wheel and swipes without the option', async ({ page }) => {
  await openInLongPage(page, false);
  expect(await turnWheel(page)).toEqual({ page: false, graph: true });
  expect(await swipe(page)).toBe(0);
});
