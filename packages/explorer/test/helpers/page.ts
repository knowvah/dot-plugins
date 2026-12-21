import type { Browser, BrowserContextOptions, Page } from 'playwright';
import { pageHtml } from '../../test-page/build-page.mjs';

/** Never reaches the network: every request is answered from memory. */
const PAGE_URL = 'https://explorer.test/';
/** Chrome's own notes about the speed of drawing in software. They say nothing about the page. */
const DRIVER_NOTE = /GL Driver Message \(OpenGL, Performance,/;

export interface TestPage {
  page: Page;
  /** Policy violations, console messages and uncaught errors. */
  problems: string[];
}

export async function openTestPage(browser: Browser, script: string, options: BrowserContextOptions): Promise<TestPage> {
  const page = await browser.newPage(options);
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
