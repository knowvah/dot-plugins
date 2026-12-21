import { type Browser, chromium, type Page } from 'playwright';
import { REAL_GRAPHS, type RealGraph } from '../test/helpers/graphs.ts';
import { openTestPage } from '../test/helpers/page.ts';
import { countLabelPixels, describeDisplay, type Drive, followPath, watchFirstView } from './drive.ts';
import { watchMemory } from './memory.ts';
import { frameStats, type Run } from './report.ts';

const OPEN_TIMEOUT_MS = 60_000;
/** Browsers slow down windows that are covered or in the background. */
const CHROME_ARGS = [
  '--disable-backgrounding-occluded-windows',
  '--disable-renderer-backgrounding',
  '--window-size=1280,930',
  '--window-position=40,40',
];
/** Moves all the time, because the viewer draws only when something changes. */
const STEPS: Drive['steps'] = [
  { end: 0.1, pan: 300, zoom: 1 },
  { end: 0.2, pan: 0, zoom: 1 },
  { end: 0.5, pan: 0, zoom: 50 },
  { end: 0.8, pan: 2_560, zoom: 50 },
  { end: 1, pan: 2_560, zoom: 1 },
];
const PATH_MS = 10_000;

export interface Display {
  gpu: string;
  hz: number;
  pixelRatio: number;
  size: string;
}
export interface Measured {
  run: Run;
  display: Display;
  chrome: string;
}
export interface Job {
  script: string;
  graph: RealGraph;
  file: string;
  load: number;
}

async function openFile(page: Page, file: string): Promise<number> {
  await page.evaluate(watchFirstView);
  await page.setInputFiles('#file', file);
  await page.waitForSelector('#status[data-status="ready"]', { state: 'attached', timeout: OPEN_TIMEOUT_MS });
  return page.evaluate(() => {
    const { chosenAt, shownAt } = globalThis as unknown as { chosenAt: number; shownAt: number };
    return shownAt - chosenAt;
  });
}

/** Zooms in again after the timed part, because reading pixels back is slow. */
async function assertLabelled(page: Page, focus: Drive['focus']): Promise<void> {
  await page.focus('#stage [tabindex="0"]');
  await page.keyboard.press('0');
  await page.evaluate(followPath, { focus, durationMs: 200, steps: [{ end: 1, pan: 0, zoom: 50 }] });
  await page.waitForTimeout(100);
  if ((await page.evaluate(countLabelPixels)) === 0) throw new Error('No labels were drawn when zoomed in');
}

async function assertComplete(page: Page, graph: RealGraph): Promise<void> {
  const { nodes, edges } = REAL_GRAPHS.find(({ name }) => name === graph)!;
  const expected = `${nodes.toLocaleString('en')} nodes, ${edges.toLocaleString('en')} edges`;
  const status = await page.textContent('#status');
  if (!status?.endsWith(expected)) throw new Error(`Expected ${expected}, but the page says: ${status}`);
}

async function measureIn(browser: Browser, { script, graph, file, load }: Job, stopMemory: () => Promise<number>) {
  // Without a set viewport the window keeps its real size and pixel ratio.
  const { page, problems } = await openTestPage(browser, script, { viewport: null });
  const display = await page.evaluate(describeDisplay);
  if (/swiftshader|llvmpipe|software/i.test(display.gpu)) throw new Error(`Chrome is not using the GPU: ${display.gpu}`);
  const firstViewMs = await openFile(page, file);
  await assertComplete(page, graph);
  const focus = { x: 0.5, y: 0.5 };
  const times = await page.evaluate(followPath, { steps: STEPS, durationMs: PATH_MS, focus });
  const memoryMB = await stopMemory();
  await assertLabelled(page, focus);
  if (problems.length > 0) throw new Error(`The page reported problems: ${problems.join('; ')}`);
  return { run: { firstViewMs, ...frameStats(times), memoryMB, load }, display, chrome: browser.version() };
}

/** One run in a new Chrome, so memory and caches never carry over. */
export async function measure(job: Job): Promise<Measured> {
  const server = await chromium.launchServer({ channel: 'chrome', headless: false, args: CHROME_ARGS });
  const stopMemory = watchMemory(server.process().pid!);
  try {
    return await measureIn(await chromium.connect(server.wsEndpoint()), job, stopMemory);
  } finally {
    await stopMemory();
    await server.close();
  }
}
