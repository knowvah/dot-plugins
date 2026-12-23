import type { Page } from 'playwright';
import { expect } from 'vitest';
import { browserTests, goToMatch, openGraph, searchFor, settle } from '../helpers/browser.js';

const GRAPH = 'digraph { a [pos="0,0"]; b [pos="100,60"]; c [pos="200,0"]; a -> b -> c }';
/** Many matches and attributes, so that both panels are as tall as they get. */
const LONG = `graph { ${Array.from({ length: 60 }, (_, i) => `n${i} [pos="${i * 80},0"${
  Array.from({ length: 40 }, (_, j) => `, key${j}="n"`).join('')}]`).join('; ')} }`;
const CORNERS = ['bottom left', 'top left', 'top right', 'bottom right'];
const test = browserTests();

const controls = (page: Page) => page.getByRole('group', { name: 'Move and zoom' });
const handle = (page: Page) => page.getByRole('button', { name: /^Move these controls/ });
/** The drawing alone, because a screenshot would also show which button has the focus. */
const picture = (page: Page) =>
  page.evaluate(() => document.querySelector<HTMLCanvasElement>('#stage canvas[data-layer="exact"]')!.toDataURL());

/** Counts the frames in which the drawing changes, from now on. */
async function countChanges(page: Page): Promise<() => Promise<number>> {
  await page.evaluate(() => {
    const canvas = document.querySelector<HTMLCanvasElement>('#stage canvas[data-layer="exact"]')!;
    let last = canvas.toDataURL();
    const state = Object.assign(globalThis, { changes: 0 });
    const look = () => {
      const now = canvas.toDataURL();
      if (now !== last) state.changes++;
      last = now;
      requestAnimationFrame(look);
    };
    look();
  });
  return () => page.evaluate(() => (globalThis as unknown as { changes: number }).changes);
}

test('glides while a key or a button is held, and stops when it is let go', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await openGraph(page, GRAPH);
  await page.focus('#stage [tabindex="0"]');
  const changes = await countChanges(page);
  const button = page.getByRole('button', { name: 'Move left' });
  const holds = [
    [() => page.keyboard.down('ArrowRight'), () => page.keyboard.up('ArrowRight')],
    [async () => { await button.hover(); await page.mouse.down(); }, () => page.mouse.up()],
  ] as const;
  for (const [hold, letGo] of holds) {
    const before = await changes();
    await hold();
    // One step would take 4 frames.
    await expect.poll(changes, { timeout: 10_000 }).toBeGreaterThan(before + 6);
    await letGo();
    await page.waitForTimeout(300);
    const after = await changes();
    await page.waitForTimeout(200);
    expect(await changes()).toBe(after);
    await page.keyboard.press('0');
    await page.waitForTimeout(100);
  }
});

test('works with the keyboard alone, and shows the whole graph again', async ({ page }) => {
  await openGraph(page, GRAPH);
  const whole = await picture(page);
  await page.getByRole('button', { name: 'Zoom in' }).press('Enter');
  await settle(page);
  expect(await picture(page)).not.toBe(whole);
  await page.getByRole('button', { name: 'Show the whole graph' }).press('Enter');
  await settle(page);
  expect(await picture(page)).toBe(whole);
  await handle(page).press('Enter');
  expect(await handle(page).getAttribute('aria-label')).toContain('at the bottom left.');
});

test('can be dragged to another corner', async ({ page }) => {
  await openGraph(page, GRAPH);
  await handle(page).hover();
  await page.mouse.down();
  await page.mouse.move(120, 120, { steps: 5 });
  await page.mouse.up();
  expect(await handle(page).getAttribute('aria-label')).toContain('at the top left.');
  const [box, stage] = [await controls(page).boundingBox(), await page.locator('#stage').boundingBox()];
  expect([box!.x - stage!.x, box!.y - stage!.y]).toEqual([8, 8]);
});

test('never covers the search box or the details', async ({ page }) => {
  await openGraph(page, LONG);
  await searchFor(page, 'n');
  await goToMatch(page, 'n0');
  for (const corner of CORNERS) {
    await handle(page).click();
    expect(await handle(page).getAttribute('aria-label')).toContain(corner);
    const own = (await controls(page).boundingBox())!;
    for (const panel of [page.getByRole('search'), page.getByLabel('Details', { exact: true })]) {
      const other = (await panel.boundingBox())!;
      const apart = own.x >= other.x + other.width || other.x >= own.x + own.width
        || own.y >= other.y + other.height || other.y >= own.y + own.height;
      expect(apart, corner).toBe(true);
    }
  }
});
