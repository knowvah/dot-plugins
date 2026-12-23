import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createLayoutService, type LayoutService } from './layout-service.js';

const PROCESS = fileURLToPath(new URL('./fixtures/layout-process.mjs', import.meta.url));
const WAIT = { timeout: 10_000 };
const request = (action: string) => ({ source: new TextEncoder().encode(action), engine: 'neato' });
const never = () => new AbortController().signal;

let folder: string;
let service: LayoutService;
beforeEach(() => {
  folder = mkdtempSync(join(tmpdir(), 'dot-layout-'));
  service = createLayoutService(PROCESS);
});
afterEach(() => {
  service.dispose();
  rmSync(folder, { recursive: true });
});

const isRunning = (pid: number) => {
  try {
    return process.kill(pid, 0);
  } catch {
    return false;
  }
};

/** Starts a layout that never ends, and waits until it is busy. */
async function hang(signal = never(), using = service) {
  const pidFile = join(folder, 'pid');
  const result = using.run(request(`hang ${pidFile}`), signal);
  result.catch(() => {});
  const pid = await vi.waitUntil(() => {
    try {
      return Number(readFileSync(pidFile, 'utf8'));
    } catch {
      return 0;
    }
  }, WAIT);
  expect(isRunning(pid)).toBe(true);
  return { result, pid };
}
/** Within the second that the roadmap asks for. */
const hasEnded = (pid: number) => vi.waitUntil(() => !isRunning(pid), { timeout: 1000 });

describe('a layout', () => {
  it('gives the graph back, laid out with the engine', async () => {
    const source = await service.run(request('echo'), never());
    expect(new TextDecoder().decode(source)).toBe('laid out with neato');
  });

  it.each([
    ['fail', 'failed', 'Line 1, column 2: bad graph'],
    ['memory', 'out of memory', 'The neato layout ran out of memory. Another engine may manage it: run "DOT: Select Layout Engine".'],
    ['crash', 'stopped unexpectedly', 'The neato layout stopped unexpectedly.'],
  ])('explains itself on %s', async (action, problem, message) => {
    await expect(service.run(request(action), never())).rejects.toMatchObject({ problem, message });
  });

  it('is ended when cancelled', async () => {
    const controller = new AbortController();
    const { result, pid } = await hang(controller.signal);
    controller.abort();
    await expect(result).rejects.toMatchObject({ name: 'AbortError' });
    await hasEnded(pid);
    await expect(service.run(request('echo'), controller.signal)).rejects.toMatchObject({ name: 'AbortError' });
  });

  it('is ended at the limit', async () => {
    const limited = createLayoutService(PROCESS, 2000);
    const { result, pid } = await hang(never(), limited);
    await expect(result).rejects.toMatchObject({ problem: 'out of time', message: expect.stringContaining('was stopped after') });
    await hasEnded(pid);
  });

  it('is ended when the extension stops', async () => {
    const { result, pid } = await hang();
    service.dispose();
    await expect(result).rejects.toMatchObject({ problem: 'stopped unexpectedly' });
    await hasEnded(pid);
  });
});

it('says so when the process cannot be started', async () => {
  const program = vi.spyOn(process, 'execPath', 'get').mockReturnValue('/no/such/program');
  try {
    await expect(service.run(request('echo'), never())).rejects.toMatchObject({
      problem: 'stopped unexpectedly', message: expect.stringContaining('could not be run'),
    });
  } finally {
    program.mockRestore();
  }
});
