import { loadavg } from 'node:os';
import { setTimeout as sleep } from 'node:timers/promises';

const MAX_LOAD = 4;
const CHECK_EVERY_MS = 30_000;

export interface LoadDeps {
  readLoad(): number;
  now(): number;
  sleep(ms: number): Promise<unknown>;
  log(message: string): void;
}

const realDeps: LoadDeps = {
  readLoad: () => loadavg()[0]!,
  now: () => performance.now(),
  sleep,
  log: (message) => console.error(message),
};

/** Resolves with the 1-minute load once it is low enough to measure. Gives up after `patienceMs`. */
export async function waitForLowLoad(patienceMs: number, deps: LoadDeps = realDeps): Promise<number> {
  const start = deps.now();
  for (;;) {
    const load = deps.readLoad();
    if (load < MAX_LOAD) return load;
    const problem = `The 1-minute load is ${load.toFixed(2)} and must be below ${MAX_LOAD}`;
    if (deps.now() - start >= patienceMs) {
      throw new Error(`${problem}. Close other programs and try again, or use --wait.`);
    }
    deps.log(`${problem}. Waiting…`);
    await deps.sleep(CHECK_EVERY_MS);
  }
}
