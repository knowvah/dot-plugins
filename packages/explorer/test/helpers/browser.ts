import { existsSync } from 'node:fs';
import { type Browser, chromium, type Page } from 'playwright';
import { afterAll, beforeAll, expect, it, vi } from 'vitest';
import { buildScript } from '../../test-page/build-page.mjs';
import { openTestPage, type TestPage } from './page.js';

const TIMEOUT_MS = 60_000;
/** Always draw in software, so every machine draws alike. */
const LAUNCH_ARGS = ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'];
/** With less motion, a key moves the graph by exactly one step at once. */
const PAGE_OPTIONS = {
  viewport: { width: 900, height: 700 }, deviceScaleFactor: 1, reducedMotion: 'reduce',
} as const;

const INSTALL = 'pnpm --filter @knowvah/dot-explorer exec playwright install chromium';
/** Set by update-baselines.mjs: a Playwright server to use in place of a browser on this machine. */
export const REMOTE_BROWSER = process.env['EXPLORER_BROWSER_SERVER'];
/** CI must never pass by skipping, so there a missing browser fails when it is launched. */
export const missingBrowser = !process.env['CI'] && !REMOTE_BROWSER && !existsSync(chromium.executablePath());

export function launchBrowser(): Promise<Browser> {
  if (!REMOTE_BROWSER) return chromium.launch({ args: LAUNCH_ARGS });
  const headers = { 'x-playwright-launch-options': JSON.stringify({ args: LAUNCH_ARGS }) };
  return chromium.connect(REMOTE_BROWSER, { headers });
}

/**
 * Defines browser tests that share one browser. Each gets a new page, and fails if the page had any problem.
 * `skip` is a reason to skip them all.
 */
export function browserTests({ skip = missingBrowser ? `run ${INSTALL}` : undefined }: { skip?: string | undefined } = {}) {
  let browser: Browser | undefined;
  let script: string;
  beforeAll(async () => {
    if (skip) return;
    [browser, script] = await Promise.all([launchBrowser(), buildScript()]);
  }, TIMEOUT_MS);
  afterAll(() => browser?.close(), TIMEOUT_MS);

  return (name: string, run: (testPage: TestPage) => Promise<void>, timeout = TIMEOUT_MS) =>
    it.skipIf(skip)(skip ? `${name} (SKIPPED: ${skip})` : name, { timeout }, async () => {
      const testPage = await openTestPage(browser!, script, PAGE_OPTIONS);
      try {
        await run(testPage);
        expect(testPage.problems).toEqual([]);
      } finally {
        await testPage.page.close();
      }
    });
}

export const noWorkers = (page: Page) =>
  vi.waitFor(() => expect(page.workers()).toHaveLength(0), { timeout: 5_000 });

export async function chooseFile(page: Page, source: string, name = 'graph.gv'): Promise<void> {
  // Clear it first: choosing the same file again would not count as a change.
  await page.setInputFiles('#file', []);
  await page.setInputFiles('#file', { name, mimeType: 'text/plain', buffer: Buffer.from(source) });
}

export async function waitForStatus(page: Page, status: string): Promise<void> {
  await page.waitForSelector(`#status[data-status="${status}"]`, { state: 'attached' });
}

/** Two frames: one to act on the last input, one to show it. */
export async function settle(page: Page): Promise<void> {
  await page.evaluate(
    () => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve))),
  );
}

export async function openGraph(page: Page, source: string): Promise<void> {
  await chooseFile(page, source);
  await waitForStatus(page, 'ready');
  await settle(page);
}

/** What the explorer says over the graph, such as progress or an error. */
export const messageOf = (page: Page) => page.locator('#stage [role="status"]').first().textContent();

/** Enters the text all at once, because each letter typed starts a search of its own. Then waits for the count. */
export async function searchFor(page: Page, text: string): Promise<void> {
  await page.focus('#stage [tabindex="0"]');
  await page.keyboard.press('/');
  await page.keyboard.insertText(text);
  // Not waitForSelector: that returns a handle, which keeps the box in memory after it closes.
  await page.locator('#stage [role="search"] [role="status"]:not(:empty)').waitFor();
  await settle(page);
}

/** Goes to the next match, and waits for its details. */
export async function goToMatch(page: Page, name: string): Promise<void> {
  await page.keyboard.press('Enter');
  await page.locator('#stage h2', { hasText: name }).waitFor();
  await settle(page);
}

export async function pressKeys(page: Page, key: string, times: number): Promise<void> {
  await page.focus('#stage [tabindex="0"]');
  for (let i = 0; i < times; i++) await page.keyboard.press(key);
  await settle(page);
}

/** Waits until Focus is on or off, and nothing is being worked out. */
export async function waitForFocus(page: Page, isOn: boolean): Promise<void> {
  await page.locator(`#stage button[aria-pressed="${isOn}"]`).waitFor();
  await page.waitForFunction(() => document.querySelector<HTMLElement>('#stage [tabindex="0"]')!.style.cursor === '');
  await settle(page);
}
