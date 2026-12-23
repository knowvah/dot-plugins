import { fileURLToPath } from 'node:url';
import * as esbuild from 'esbuild';
import type { Page } from 'playwright';
import { afterAll, beforeAll, expect, it, vi } from 'vitest';
import { launchBrowser, missingBrowser, noWorkers } from '../helpers/browser.js';
import { type Site, type SiteFiles, serveSite, STRICT_POLICY } from '../helpers/site.js';

const root = fileURLToPath(new URL('../..', import.meta.url));
const PAIR = 'graph { alpha [pos="0,0"]; beta [pos="100,60"]; alpha -- beta }';
const GRAPHS = { '/pair.gv': PAIR, '/no-positions.gv': 'graph { a -- b }', '/broken.gv': 'graph { secret -> }' };
/** The viewer, src/index.ts, is a file of its own that the element asks for when it needs it. */
const VIEWER = /^\/src-\w+\.js$/;
const TIMEOUT_MS = 60_000;

const page = (body: string) =>
  `<!doctype html><script type="module" src="/main.js"></script>${body}`;
const PAGES = {
  '/': page('<dot-explorer id="one" src="/pair.gv"><a href="/pair.gv">Download</a></dot-explorer>'),
  '/tall/': page('<link rel="stylesheet" href="/tall.css"><p></p><dot-explorer id="low" src="/pair.gv"></dot-explorer>'),
  '/many/': page(
    ['pair', 'no-positions', 'broken', 'missing', 'pair']
      .map((name, i) => `<dot-explorer id="e${i}" src="/${name}.gv"><em>instead ${i}</em></dot-explorer>`).join(''),
  ),
};

let browser: Awaited<ReturnType<typeof launchBrowser>>;
let site: Site;

async function buildSite(): Promise<SiteFiles> {
  const { outputFiles } = await esbuild.build({
    absWorkingDir: root,
    entryPoints: { main: 'test/sites/main.ts', 'data/worker': 'src/data/worker.ts' },
    outdir: '/', bundle: true, splitting: true, format: 'esm', write: false, logLevel: 'error',
  });
  const files: SiteFiles = new Map(outputFiles.map(({ path, contents }) => [path, contents]));
  for (const [path, html] of Object.entries(PAGES)) files.set(`${path}index.html`, html);
  for (const [path, graph] of Object.entries(GRAPHS)) files.set(path, graph);
  return files.set('/tall.css', 'p { height: 5000px; } dot-explorer { height: 300px; }');
}

beforeAll(async () => {
  if (missingBrowser) return;
  [browser, site] = await Promise.all([launchBrowser(), buildSite().then((files) => serveSite(files, STRICT_POLICY))]);
}, TIMEOUT_MS);
afterAll(async () => {
  site?.close();
  await browser?.close();
}, TIMEOUT_MS);

/** Runs a test on a page of the site. Anything the browser blocks or throws fails it. */
const test = (name: string, path: keyof typeof PAGES, run: (page: Page) => Promise<void>) =>
  it.skipIf(missingBrowser)(name, { timeout: TIMEOUT_MS }, async () => {
    const tab = await browser.newPage({ viewport: { width: 900, height: 700 } });
    const problems: string[] = [];
    tab.on('pageerror', ({ message }) => problems.push(message));
    tab.on('console', (message) => {
      if (message.text().includes('Content Security Policy')) problems.push(message.text());
    });
    site.requests.length = 0;
    try {
      await tab.goto(new URL(path, site.url).href);
      await run(tab);
      expect(problems).toEqual([]);
    } finally {
      await tab.close();
    }
  });

const events = (tab: Page) => tab.evaluate(() => (globalThis as unknown as { events: unknown[] }).events);
const waitForEvents = (tab: Page, count: number) =>
  vi.waitFor(async () => expect(await events(tab)).toHaveLength(count), { timeout: 20_000 });

test('shows a graph under a strict policy, 500 px high, and searches it', '/', async (tab) => {
  await waitForEvents(tab, 1);
  expect(await events(tab)).toEqual([['one', 'ready', { nodes: 2, edges: 1 }]]);
  const explorer = tab.locator('dot-explorer');
  expect((await explorer.boundingBox())!.height).toBe(500);
  expect(await tab.getByText('Download').isVisible()).toBe(false);
  await explorer.click({ position: { x: 450, y: 20 } });
  await tab.keyboard.press('/');
  await tab.keyboard.insertText('beta');
  await tab.locator('[role="search"] [role="status"]', { hasText: '1' }).waitFor();
  await tab.keyboard.press('Enter');
  await tab.locator('h2', { hasText: 'beta' }).waitFor();
});

test('loads nothing until it is nearly on screen, then keeps the height it was given', '/tall/', async (tab) => {
  await tab.waitForTimeout(500);
  expect(site.requests).not.toContain('/pair.gv');
  expect(site.requests).not.toContainEqual(expect.stringMatching(VIEWER));
  await tab.evaluate(() => scrollTo(0, 5000));
  await waitForEvents(tab, 1);
  expect(site.requests).toEqual(expect.arrayContaining(['/pair.gv', expect.stringMatching(VIEWER)]));
  expect((await tab.locator('dot-explorer').boundingBox())!.height).toBe(300);
});

test('keeps several on one page apart, and shows what is inside those that fail', '/many/', async (tab) => {
  for (let i = 0; i < 5; i++) await tab.locator(`#e${i}`).scrollIntoViewIfNeeded();
  await waitForEvents(tab, 5);
  const seen = (await events(tab)) as [string, string, unknown][];
  expect(Object.fromEntries(seen.map(([id, ...rest]) => [id, rest]))).toEqual({
    e0: ['ready', { nodes: 2, edges: 1 }],
    e1: ['error', { reason: 'needs-layout' }],
    e2: ['error', { reason: 'failed', line: 1, column: expect.any(Number) }],
    e3: ['error', { reason: 'download' }],
    e4: ['ready', { nodes: 2, edges: 1 }],
  });
  const showsContent = (i: number) => tab.getByText(`instead ${i}`).isVisible();
  expect(await Promise.all([0, 1, 2, 3, 4].map(showsContent))).toEqual([false, true, true, true, false]);
  expect(tab.workers()).toHaveLength(2);
});

test('ends the worker when it is removed, and loads again when it is put back', '/', async (tab) => {
  await waitForEvents(tab, 1);
  await tab.evaluate(() => {
    const element = document.querySelector('dot-explorer')!;
    element.remove();
    Object.assign(globalThis, { element });
  });
  await noWorkers(tab);
  await tab.evaluate(() => document.body.append((globalThis as unknown as { element: Element }).element));
  await waitForEvents(tab, 2);
});
