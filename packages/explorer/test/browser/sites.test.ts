import { mkdir, readdir, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import type { Page } from 'playwright';
import { build, createServer } from 'vitepress';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import webpack from 'webpack';
import { launchBrowser, missingBrowser, noWorkers } from '../helpers/browser.js';
import { installSite } from '../helpers/installed-site.js';
import { type SiteFiles, serveSite } from '../helpers/site.js';

const PAIR = 'graph { alpha [pos="0,0"]; beta [pos="100,60"]; alpha -- beta }';
/** The folder of the address the VitePress site is served from. */
const BASE = '/docs/';
const TIMEOUT_MS = 90_000;
/** How a site that bundles with webpack looks to a browser. The element must be on screen at once. */
const PAGE = '<!doctype html><dot-explorer src="/pair.gv"><em>instead</em></dot-explorer><script src="/main.js"></script>';

let browser: Awaited<ReturnType<typeof launchBrowser>>;
beforeAll(async () => {
  if (!missingBrowser) browser = await launchBrowser();
}, TIMEOUT_MS);
afterAll(() => browser?.close(), TIMEOUT_MS);

const test = (name: string, run: () => Promise<void>) => it.skipIf(missingBrowser)(name, { timeout: TIMEOUT_MS }, run);

async function filesIn(folder: string, base = '/'): Promise<SiteFiles> {
  const entries = await readdir(folder, { recursive: true, withFileTypes: true });
  const files = entries.filter((entry) => entry.isFile()).map(({ parentPath, name }) => join(parentPath, name));
  return new Map(await Promise.all(files.map(async (file) => [base + file.slice(folder.length + 1), await readFile(file)] as const)));
}

async function visit(url: string, run: (tab: Page) => Promise<void>): Promise<void> {
  const tab = await browser.newPage({ viewport: { width: 1200, height: 900 } });
  const problems: string[] = [];
  tab.on('pageerror', ({ message }) => problems.push(message));
  try {
    await tab.goto(url);
    await run(tab);
    expect(problems).toEqual([]);
  } finally {
    await tab.close();
  }
}

/** The search is offered only once a graph is on screen. */
const showsGraph = (tab: Page) => tab.getByRole('button', { name: 'Search' }).and(tab.locator('dot-explorer button')).waitFor();

async function buildWithWebpack(site: string): Promise<string> {
  const path = join(site, 'built');
  await new Promise<void>((resolve, reject) => {
    webpack({ mode: 'production', context: site, entry: './main.js', output: { path }, performance: { hints: false } }, (error, stats) => {
      if (error || stats!.hasErrors()) reject(error ?? new Error(stats!.toString('errors-only')));
      else resolve();
    });
  });
  return path;
}

test('works in a webpack build with no setup', async () => {
  const built = await buildWithWebpack(await installSite('webpack'));
  const files = (await filesIn(built)).set('/index.html', PAGE).set('/pair.gv', PAIR);
  const site = await serveSite(files);
  try {
    await visit(site.url, showsGraph);
  } finally {
    site.close();
  }
});

async function installVitePress(): Promise<string> {
  const site = await installSite('vitepress', 'vitepress', ['vue']);
  await mkdir(join(site, 'public'));
  await writeFile(join(site, 'public/pair.gv'), PAIR);
  return site;
}

describe('VitePress', () => {
  let root: string;
  beforeAll(async () => {
    if (!missingBrowser) root = await installVitePress();
  });

  test('works in a build, keeps its keys from the site, and ends when the reader goes to another page', async () => {
    const outDir = join(root, 'built');
    await build(root, { outDir });
    const site = await serveSite(await filesIn(outDir, BASE));
    try {
      await visit(new URL(BASE, site.url).href, async (tab) => {
        await showsGraph(tab);
        const siteSearch = tab.locator('.VPLocalSearchBox');
        await tab.locator('dot-explorer').click({ position: { x: 300, y: 480 } });
        await tab.keyboard.press('/');
        await tab.keyboard.type('a/b');
        expect(await tab.locator('dot-explorer input').inputValue()).toBe('a/b');
        expect(await siteSearch.count()).toBe(0);
        await tab.locator('h1').click();
        await tab.keyboard.press('/');
        await siteSearch.waitFor();
        await tab.keyboard.press('Escape');
        expect(tab.workers()).toHaveLength(1);
        await tab.getByRole('link', { name: 'Go on' }).click();
        await tab.getByRole('heading', { name: 'Without one' }).waitFor();
        await noWorkers(tab);
      });
    } finally {
      site.close();
    }
  });

  test('works in the dev server, on the first visit', async () => {
    // The build above leaves this at `production` for the whole process.
    vi.stubEnv('NODE_ENV', 'development');
    const server = await createServer(root, { host: '127.0.0.1', port: 0 });
    await server.listen();
    try {
      await visit(server.resolvedUrls!.local[0]!, showsGraph);
    } finally {
      await server.close();
      vi.unstubAllEnvs();
    }
  });
});
