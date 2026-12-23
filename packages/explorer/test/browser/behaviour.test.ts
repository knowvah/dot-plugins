import type { Page } from 'playwright';
import { expect, it, vi } from 'vitest';
import { MAX_EXACT } from '../../src/view/exact.js';
import { browserTests, chooseFile, goToMatch, messageOf, noWorkers, openGraph, pressKeys, searchFor, waitForStatus } from '../helpers/browser.js';
import { generateMesh } from '../helpers/generate.js';

const test = browserTests();

/** Pixels with anything on them in the exact drawing. */
const exactInk = (page: Page) =>
  page.evaluate(() => {
    const canvas = document.querySelector<HTMLCanvasElement>('#stage canvas[data-layer="exact"]')!;
    // Read a copy: reading the real canvas again and again makes Chrome log a warning.
    const copy = new OffscreenCanvas(canvas.width, canvas.height).getContext('2d', { willReadFrequently: true })!;
    copy.drawImage(canvas, 0, 0);
    const { data } = copy.getImageData(0, 0, canvas.width, canvas.height);
    return data.filter((value, i) => i % 4 === 3 && value > 0).length;
  });

test('keeps answering while a large file is parsed, and stops when cancelled', async ({ page }) => {
  const started = page.waitForEvent('worker');
  // All of it in the page: on a busy machine, a look from outside may come too late. Making the file here also avoids
  // Playwright's own way of choosing one, which keeps the page busy while it copies the bytes.
  const { message, longestTask } = await page.evaluate((source) => new Promise<{ message: string; longestTask: number }>((resolve) => {
    const transfer = new DataTransfer();
    transfer.items.add(new File([source], 'graph.gv'));
    const start = performance.now();
    // The page's own work, not the time between events, because the page may have to wait for a processor.
    let longestTask = 0;
    const note = (entries: PerformanceEntryList) => {
      for (const { startTime, duration } of entries) if (startTime >= start) longestTask = Math.max(longestTask, duration);
    };
    const tasks = new PerformanceObserver((list) => note(list.getEntries()));
    tasks.observe({ type: 'longtask' });
    const stage = document.getElementById('stage')!;
    const messages = new MutationObserver(() => {
      const [message, seconds] = /Parsing… (\d+\.\d) s/.exec(stage.textContent!) ?? [];
      if (!message || Number(seconds) < 0.4) return;
      messages.disconnect();
      document.getElementById('cancel')!.click();
      note(tasks.takeRecords());
      resolve({ message, longestTask });
    });
    messages.observe(stage, { subtree: true, childList: true, characterData: true });
    dispatchEvent(new DragEvent('drop', { dataTransfer: transfer, cancelable: true }));
  }), generateMesh(120_000, 1));
  expect(message).toMatch(/^Parsing… \d+\.\d s$/);
  // A parse on the page itself would be one task as long as the parse so far.
  expect(longestTask).toBeLessThan(300);
  await started;
  await waitForStatus(page, 'cancelled');
  expect(await page.textContent('#status')).toBe('Cancelled graph.gv');
  expect(await messageOf(page)).toBe('');
  await noWorkers(page);
});

test('brings back the same picture, with the selection and matches, after losing the WebGL context', async ({ page }) => {
  const stage = page.locator('#stage');
  await openGraph(page, 'graph { a [pos="0,0"] }');
  const other = await stage.screenshot();
  await openGraph(page, generateMesh(300, 1));
  await pressKeys(page, '+', 3);
  await searchFor(page, 'n1');
  await goToMatch(page, 'n1');
  const before = await stage.screenshot();
  expect(before.equals(other)).toBe(false);
  const lost = await page.evaluate(() => {
    const canvas = document.querySelector<HTMLCanvasElement>('#stage canvas:not([data-layer])')!;
    canvas.dataset.old = 'true';
    const context = canvas.getContext('webgl2')!;
    context.getExtension('WEBGL_lose_context')!.loseContext();
    return context.isContextLost();
  });
  expect(lost).toBe(true);
  await page.waitForSelector('#stage canvas[data-old]', { state: 'detached' });
  await vi.waitFor(async () => expect((await stage.screenshot()).equals(before)).toBe(true), { timeout: 10_000 });
});

test('draws exactly once few enough items are in view', async ({ page }) => {
  await openGraph(page, generateMesh(MAX_EXACT, 1));
  expect(await exactInk(page)).toBe(0);
  await pressKeys(page, '+', 8);
  expect(await exactInk(page)).toBeGreaterThan(2_000);
  await pressKeys(page, '0', 1);
  expect(await exactInk(page)).toBe(0);
});

test('shows where a syntax error is, and markup from the file as text', async ({ page }) => {
  await chooseFile(page, 'graph {\n  a [label="<img src=x>" "<img src=y>"];\n}\n');
  await waitForStatus(page, 'error');
  expect(await messageOf(page)).toMatch(/^Line 2, column \d+: /);
  expect(await page.locator('#stage img').count()).toBe(0);
});

test('suggests the SVG preview when WebGL2 is unavailable', async ({ page }) => {
  await page.evaluate(() => {
    const original = HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext = function (this: HTMLCanvasElement, type: string, options?: unknown) {
      return type === 'webgl2' ? null : original.call(this, type as '2d', options);
    } as typeof original;
  });
  await chooseFile(page, 'graph { a [pos="0,0"] }');
  await waitForStatus(page, 'error');
  expect(await messageOf(page)).toMatch(/WebGL2 is not available here\. Try the SVG preview/);
});

test('collects a policy violation, which would fail any of these tests', async ({ page, problems }) => {
  await page.evaluate(() => {
    const script = document.createElement('script');
    script.textContent = 'globalThis.sneaky = true';
    document.body.append(script);
  });
  await vi.waitFor(() => expect(problems).toContain('policy: script-src-elem blocked inline'));
  expect(await page.evaluate(() => 'sneaky' in globalThis)).toBe(false);
  problems.length = 0;
});

it.runIf(process.env['CI'])('never skips browser tests in CI', async () => {
  const { missingBrowser } = await import('../helpers/browser.js');
  expect(missingBrowser).toBe(false);
});
