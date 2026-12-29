import { createExplorer } from '@knowvah/dot-explorer';
import { LAYOUTS } from './graphs.ts';

declare const DATA_WORKER: string;
declare const LAYOUT_WORKER: string;

const say = (text: string) => console.log(`SPIKE ${text}`);
const results: Record<string, unknown> = { mode: new URLSearchParams(location.search).get('mode') };
const violations: string[] = [];
const errors: string[] = [];
document.addEventListener('securitypolicyviolation', (e) => violations.push(`${e.violatedDirective} ${e.blockedURI}`));
addEventListener('error', (e) => errors.push(String(e.message)));
addEventListener('unhandledrejection', (e) => errors.push(String(e.reason)));

function blobWorker(code: string): Worker {
  const url = URL.createObjectURL(new Blob([code], { type: 'text/javascript' }));
  try {
    return new Worker(url);
  } finally {
    URL.revokeObjectURL(url);
  }
}

/** One question to a new worker, which is ended afterwards. */
function ask(code: string, message: unknown, limitMs: number): Promise<unknown> {
  return new Promise((resolve) => {
    const worker = blobWorker(code);
    const done = (answer: unknown) => {
      clearTimeout(timer);
      worker.terminate();
      resolve(answer);
    };
    const timer = setTimeout(() => done({ timedOut: limitMs }), limitMs);
    worker.onmessage = ({ data }) => done(data);
    worker.onerror = (e) => done({ workerError: String(e.message) });
    worker.postMessage(message);
  });
}

const PROBE_WORKER = `
onmessage = ({ data }) => {
  if (data === 'stack') {
    let depth = 0;
    const down = () => { depth++; down(); };
    try { down(); } catch (e) {}
    postMessage(depth);
  }
  if (data === 'buffers') {
    const held = [];
    const size = 256 * 1024 * 1024;
    try {
      for (let i = 0; i < 20; i++) {
        const block = new Uint8Array(size);
        for (let j = 0; j < size; j += 4096) block[j] = 1;
        held.push(block);
      }
      postMessage({ MB: held.length * 256 });
    } catch (e) {
      postMessage({ MB: held.length * 256, error: String(e) });
    }
  }
  if (data === 'heap') {
    // Plain objects, as the layout engine makes. Ends the process when the limit is reached.
    const held = [];
    let count = 0;
    for (;;) {
      const chunk = [];
      for (let i = 0; i < 1e6; i++) chunk.push({ a: i, b: i + 1, c: null, d: 'x' });
      held.push(chunk);
      count++;
      if (count % 5 === 0) console.log('SPIKE heap objects (millions): ' + count);
    }
  }
};`;

function environment() {
  const memory = (performance as unknown as { memory?: { jsHeapSizeLimit: number } }).memory;
  return {
    userAgent: navigator.userAgent,
    pixelRatio: devicePixelRatio,
    cores: navigator.hardwareConcurrency,
    heapLimitMB: memory && Math.round(memory.jsHeapSizeLimit / 1e6),
    crossOriginIsolated,
    sharedArrayBuffer: typeof SharedArrayBuffer !== 'undefined',
    offscreenCanvas: typeof OffscreenCanvas !== 'undefined',
    size: `${innerWidth}x${innerHeight}`,
    hidden: document.hidden,
  };
}

function webgl() {
  const gl = document.createElement('canvas').getContext('webgl2');
  if (!gl) return { webgl2: false };
  const info = gl.getExtension('WEBGL_debug_renderer_info');
  const noCaveat = !!document.createElement('canvas').getContext('webgl2', { failIfMajorPerformanceCaveat: true });
  const answer = {
    webgl2: true,
    gpu: String(info ? gl.getParameter(info.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER)),
    maxTextureSize: gl.getParameter(gl.MAX_TEXTURE_SIZE),
    withoutPerformanceCaveat: noCaveat,
  };
  gl.getExtension('WEBGL_lose_context')?.loseContext();
  return answer;
}

const nextFrame = () => new Promise<number>((resolve) => requestAnimationFrame(resolve));

async function displayHz(): Promise<number> {
  const times: number[] = [];
  while (times.length < 61) times.push(await nextFrame());
  const gaps = times.slice(1).map((time, i) => time - times[i]!).sort((a, b) => a - b);
  return Math.round(1000 / gaps[30]!);
}

interface Step { end: number; pan: number; zoom: number }
const STEPS: Step[] = [
  { end: 0.1, pan: 300, zoom: 1 },
  { end: 0.2, pan: 0, zoom: 1 },
  { end: 0.5, pan: 0, zoom: 50 },
  { end: 0.8, pan: 2_560, zoom: 50 },
  { end: 1, pan: 2_560, zoom: 1 },
];
const PATH_MS = 10_000;

/** The explorer benchmark's path, from packages/explorer/bench/drive.ts. */
async function followPath(): Promise<number[]> {
  const target = document.querySelector<HTMLElement>('#stage [tabindex="0"]')!;
  const { left, top, width, height } = target.getBoundingClientRect();
  const clientX = left + width * 0.5;
  const clientY = top + height * 0.5;
  const at = (progress: number) => {
    const index = STEPS.findIndex(({ end }) => progress <= end);
    const to = STEPS[index]!;
    const from = STEPS[index - 1] ?? { end: 0, pan: 0, zoom: 1 };
    const share = (progress - from.end) / (to.end - from.end);
    return { pan: from.pan + (to.pan - from.pan) * share, zoom: from.zoom * (to.zoom / from.zoom) ** share };
  };
  const send = (type: string, pan: number) =>
    target.dispatchEvent(new PointerEvent(type, { pointerId: 1, button: 0, clientX: clientX + pan, clientY, bubbles: true }));
  const start = await nextFrame();
  const times = [start];
  let last = at(0);
  send('pointerdown', 0);
  while (times.at(-1)! - start < PATH_MS) {
    const now = at(Math.min(1, (times.at(-1)! - start) / PATH_MS));
    if (now.pan !== last.pan) send('pointermove', now.pan);
    if (now.zoom !== last.zoom) {
      const deltaY = -Math.log(now.zoom / last.zoom) / 0.002;
      target.dispatchEvent(new WheelEvent('wheel', { deltaY, clientX, clientY, bubbles: true, cancelable: true }));
    }
    last = now;
    times.push(await nextFrame());
  }
  send('pointerup', last.pan);
  return times;
}

function frameStats(times: number[]) {
  const gaps = times.slice(1).map((time, i) => time - times[i]!).sort((a, b) => a - b);
  const seconds = (times.at(-1)! - times[0]!) / 1000;
  return {
    frames: gaps.length,
    averageFps: Math.round((gaps.length / seconds) * 10) / 10,
    slowest1PercentMs: Math.round(gaps[Math.floor(gaps.length * 0.99)]! * 10) / 10,
    slowestMs: Math.round(gaps.at(-1)! * 10) / 10,
  };
}

async function explore(name: string) {
  const stage = document.getElementById('stage')!;
  const fetchStart = performance.now();
  const response = await fetch(`/graph/${name}`);
  const bytes = await response.arrayBuffer();
  const fetchMs = Math.round(performance.now() - fetchStart);
  const MB = Math.round(bytes.byteLength / 1e5) / 10;
  const explorer = createExplorer(stage, { createWorker: () => blobWorker(DATA_WORKER), onError: (e) => errors.push(e.message) });
  try {
    const openStart = performance.now();
    const result = await explorer.open(bytes);
    await nextFrame();
    const openMs = Math.round(performance.now() - openStart);
    if (result.status !== 'ready') return { MB, fetchMs, openMs, result };
    const frames = frameStats(await followPath());
    return { MB, fetchMs, openMs, result, ...frames, hiddenAfter: document.hidden };
  } finally {
    explorer.dispose();
  }
}

async function step(name: string, run: () => unknown): Promise<void> {
  say(`${name}…`);
  try {
    results[name] = await run();
  } catch (error) {
    results[name] = { failed: String((error as Error)?.message ?? error) };
  }
  say(`${name}: ${JSON.stringify(results[name])}`);
}

async function main(): Promise<void> {
  await step('environment', environment);
  await step('webgl', webgl);
  await step('displayHz', displayHz);
  await step('stackDepthPage', () => {
    let depth = 0;
    const down = () => { depth++; down(); };
    try { down(); } catch {}
    return depth;
  });
  await step('stackDepthWorker', () => ask(PROBE_WORKER, 'stack', 20_000));
  await step('explore 4elt.gv', () => explore('4elt.gv'));
  await step('explore world.gv', () => explore('world.gv'));
  for (const { name, source, engine } of LAYOUTS) {
    await step(`layout: ${name}`, () => ask(LAYOUT_WORKER, { source: new TextEncoder().encode(source()), engine }, 120_000));
  }
  await step('buffersInWorker', () => ask(PROBE_WORKER, 'buffers', 60_000));
  results['violations'] = violations;
  results['errors'] = errors;
  const text = JSON.stringify(results);
  console.log(`SPIKE_RESULT ${text}`);
  const query = (globalThis as unknown as { __jsq?: (text: string) => void }).__jsq;
  say(`jsquery available: ${typeof query}`);
  query?.('x'.repeat(5_000_000));
  // Last, because reaching the limit is expected to end the page's process.
  say('heap…');
  const worker = blobWorker(PROBE_WORKER);
  worker.onerror = (e) => console.log(`SPIKE_END heap worker error: ${e.message}`);
  worker.postMessage('heap');
  setTimeout(() => console.log('SPIKE_END heap: no end after 150 s'), 150_000);
}

void main();
