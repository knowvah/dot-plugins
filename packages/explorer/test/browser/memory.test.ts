import type { CDPSession } from 'playwright';
import { expect, vi } from 'vitest';
import { browserTests, chooseFile, goToMatch, noWorkers, openGraph, searchFor, settle } from '../helpers/browser.js';
import { generateTree } from '../helpers/generate.js';

const test = browserTests();
/** Only to end a test that hangs. Drawing in software takes seconds per round, and far longer on a busy machine. */
const MANY_VIEWS_MS = 600_000;

interface Usage {
  heap: number;
  /** Typed arrays and other buffers. */
  buffers: number;
  elements: number;
  listeners: number;
}

async function readUsage(session: CDPSession): Promise<Usage> {
  await session.send('HeapProfiler.collectGarbage');
  const heap = (await session.send('Runtime.getHeapUsage')) as { usedSize: number; backingStorageSize: number };
  const { nodes, jsEventListeners } = await session.send('Memory.getDOMCounters');
  return { heap: heap.usedSize, buffers: heap.backingStorageSize, elements: nodes, listeners: jsEventListeners };
}

/** How much the lowest of the last readings is above the lowest of the early ones. */
function growth(usage: Usage[], key: keyof Usage): number {
  const lowest = (readings: Usage[]) => Math.min(...readings.map((reading) => reading[key]));
  return lowest(usage.slice(-5)) - lowest(usage.slice(3, 8));
}

test('leaves no workers behind and stops using more memory after 20 rounds of opening, searching, focusing and closing', async ({ page }) => {
  const session = await page.context().newCDPSession(page);
  const nodes = 3_000;
  const source = generateTree(nodes, 1);
  const usage: Usage[] = [];
  for (let i = 0; i < 20; i++) {
    await openGraph(page, source);
    await searchFor(page, 'host 1');
    await goToMatch(page, 'n1');
    await page.click('#stage button[aria-pressed="false"]');
    await page.locator('#stage button[aria-pressed="true"]').waitFor();
    await settle(page);
    await page.click('#close');
    await settle(page);
    usage.push(await readUsage(session));
  }
  await noWorkers(page);
  const positionBytes = nodes * 2 * Float32Array.BYTES_PER_ELEMENT;
  expect(growth(usage, 'buffers')).toBeLessThan(positionBytes);
  expect(growth(usage, 'elements')).toBeLessThanOrEqual(0);
  expect(growth(usage, 'listeners')).toBeLessThanOrEqual(0);
  // The heap keeps growing slightly as code is compiled. Keeping each closed view added about 2 MB here.
  expect(growth(usage, 'heap')).toBeLessThan(1_200_000);
}, MANY_VIEWS_MS);

test('cleans up a graph that is closed while it is first being drawn', async ({ page }) => {
  const session = await page.context().newCDPSession(page);
  const stage = page.locator('#stage');
  const closeEarly = async () => {
    // In the page, because "Drawing" shows for about one frame, which a busy machine misses from outside.
    await page.evaluate(() => {
      const stage = document.getElementById('stage')!;
      new MutationObserver((_, observer) => {
        if (!stage.textContent!.startsWith('Drawing')) return;
        observer.disconnect();
        document.getElementById('close')!.click();
        document.body.dataset.closed = 'early';
      }).observe(stage, { childList: true, characterData: true, subtree: true });
    });
    await chooseFile(page, 'digraph { a [pos="0,0"]; b [pos="9,9"]; a -> b }');
    await page.waitForSelector('body[data-closed]');
    await page.evaluate(() => delete document.body.dataset.closed);
    expect(await stage.locator('*').count()).toBe(0);
  };
  await closeEarly();
  await page.waitForTimeout(1_000);
  const first = await readUsage(session);
  for (let i = 0; i < 4; i++) await closeEarly();
  await noWorkers(page);
  await vi.waitFor(async () => {
    const last = await readUsage(session);
    expect([last.elements, last.listeners]).toEqual([first.elements, first.listeners]);
  }, { timeout: 10_000, interval: 500 });
});
