// @vitest-environment jsdom
import type { ExplorerOptions } from '@knowvah/dot-explorer';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';

const viewer = vi.hoisted(() => ({ create: vi.fn(), open: vi.fn() }));
vi.mock('@knowvah/dot-explorer', () => ({ createExplorer: viewer.create }));

const WORKER_URL = 'blob:worker';
const post = vi.fn();
const revoke = vi.fn();
/** Set to make starting a worker fail. */
let workerError: Error | undefined;

beforeEach(async () => {
  vi.resetModules();
  workerError = undefined;
  viewer.open.mockResolvedValue({ status: 'ready', nodes: 1, edges: 0 });
  viewer.create.mockReturnValue({ open: viewer.open });
  document.body.innerHTML = '<div id="stage"></div><div id="changed" hidden><button id="reload"></button></div>';
  vi.stubGlobal('acquireVsCodeApi', () => ({ postMessage: post }));
  vi.stubGlobal('WORKER_CODE', 'worker code');
  vi.stubGlobal('Worker', class {
    constructor(readonly url: string) {
      if (workerError) throw workerError;
    }
  });
  vi.stubGlobal('URL', Object.assign(class extends URL {}, { createObjectURL: () => WORKER_URL, revokeObjectURL: revoke }));
  await import('./main.js');
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.clearAllMocks();
});

function sendFile(): ArrayBuffer {
  const bytes = new ArrayBuffer(3);
  dispatchEvent(new MessageEvent('message', { data: { type: 'open', bytes } }));
  return bytes;
}
const options = (): ExplorerOptions => viewer.create.mock.calls[0]![1];

it('starts in its page, and opens the file it is sent', async () => {
  expect(post.mock.calls).toEqual([[{ type: 'ready' }]]);
  const bytes = sendFile();
  expect(viewer.create.mock.calls[0]![0]).toBe(document.getElementById('stage'));
  expect(viewer.open.mock.calls).toEqual([[bytes, { layout: expect.any(Function) }]]);
  await vi.waitFor(() =>
    expect(post).toHaveBeenLastCalledWith({ type: 'result', result: { status: 'ready', nodes: 1, edges: 0 } }));
});

it('reports what the content policy blocks', () => {
  const event = Object.assign(new Event('securitypolicyviolation'), { violatedDirective: 'img-src', blockedURI: 'data' });
  document.dispatchEvent(event);
  expect(post).toHaveBeenLastCalledWith({ type: 'violation', directive: 'img-src', blocked: 'data' });
});

it('starts its worker from the bundled code, and always releases the address', () => {
  sendFile();
  expect(options().createWorker('data')).toMatchObject({ url: WORKER_URL });
  expect(revoke.mock.calls).toEqual([[WORKER_URL]]);
  workerError = new Error('Blocked');
  expect(() => options().createWorker('data')).toThrow('Blocked');
  expect(revoke).toHaveBeenCalledTimes(2);
});
