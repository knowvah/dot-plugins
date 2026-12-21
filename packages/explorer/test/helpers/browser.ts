import { existsSync } from 'node:fs';
import { type Browser, chromium, type Page } from 'playwright';
import { afterAll, beforeAll, expect, it, vi } from 'vitest';
import { buildScript, pageHtml } from '../../test-page/build-page.mjs';

/** Never reaches the network: every request is answered from memory. */
const PAGE_URL = 'https://explorer.test/';
const TIMEOUT_MS = 60_000;
/** Always draw in software, so every machine draws alike. */
const LAUNCH_ARGS = ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'];
/** Chrome's own notes about the speed of drawing in software. They say nothing about the page. */
const DRIVER_NOTE = /GL Driver Message \(OpenGL, Performance,/;
export const VIEWPORT = { width: 900, height: 700 };

const INSTALL = 'pnpm --filter @knowvah/dot-explorer exec playwright install chromium';
/** Set by update-baselines.mjs: a Playwright server to use in place of a browser on this machine. */
export const REMOTE_BROWSER = process.env['EXPLORER_BROWSER_SERVER'];
/** CI must never pass by skipping, so there a missing browser fails when it is launched. */
export const missingBrowser = !process.env['CI'] && !REMOTE_BROWSER && !existsSync(chromium.executablePath());

function launchBrowser(): Promise<Browser> {
  if (!REMOTE_BROWSER) return chromium.launch({ args: LAUNCH_ARGS });
  const headers = { 'x-playwright-launch-options': JSON.stringify({ args: LAUNCH_ARGS }) };
  return chromium.connect(REMOTE_BROWSER, { headers });
}

export interface TestPage {
  page: Page;
  /** Policy violations, console messages and uncaught errors. */
  problems: string[];
}

export async function openTestPage(browser: Browser, script: string): Promise<TestPage> {
  const page = await browser.newPage({ viewport: VIEWPORT, deviceScaleFactor: 1 });
  const problems: string[] = [];
  page.on('console', (message) => {
    if (!DRIVER_NOTE.test(message.text())) problems.push(`console: ${message.text()}`);
  });
  page.on('pageerror', (error) => problems.push(`error: ${error.message}`));
  await page.exposeFunction('reportViolation', (text: string) => problems.push(`policy: ${text}`));
  await page.addInitScript(() => {
    document.addEventListener('securitypolicyviolation', ({ effectiveDirective, blockedURI }) => {
      const report = (globalThis as unknown as { reportViolation(text: string): void }).reportViolation;
      report(`${effectiveDirective} blocked ${blockedURI || 'inline'}`);
    });
  });
  const body = await pageHtml(script);
  await page.route('**/*', (route) =>
    route.request().url() === PAGE_URL
      ? route.fulfill({ contentType: 'text/html; charset=utf-8', body })
      : route.abort(),
  );
  await page.goto(PAGE_URL);
  return { page, problems };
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
  afterAll(() => browser?.close());

  return (name: string, run: (testPage: TestPage) => Promise<void>, timeout = TIMEOUT_MS) =>
    it.skipIf(skip)(skip ? `${name} (SKIPPED: ${skip})` : name, { timeout }, async () => {
      const testPage = await openTestPage(browser!, script);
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

export async function pressKeys(page: Page, key: string, times: number): Promise<void> {
  await page.focus('#stage [tabindex="0"]');
  for (let i = 0; i < times; i++) await page.keyboard.press(key);
  await settle(page);
}
