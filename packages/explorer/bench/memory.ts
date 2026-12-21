import { execFile } from 'node:child_process';
import { setTimeout as sleep } from 'node:timers/promises';
import { promisify } from 'node:util';

const SAMPLE_EVERY_MS = 200;
const PS_TIMEOUT_MS = 5_000;
const run = promisify(execFile);

/** `psOutput` has one "pid parent memory-in-KB" line per process. */
export function treeMemoryMB(psOutput: string, rootPid: number): number {
  const rows = psOutput.trim().split('\n').map((line) => line.trim().split(/\s+/).map(Number));
  const inTree = new Set([rootPid]);
  // Children can be listed before their parents, so repeat until nothing is added.
  for (let before = 0; before !== inTree.size; ) {
    before = inTree.size;
    for (const [pid, parent] of rows) if (inTree.has(parent!)) inTree.add(pid!);
  }
  return rows.reduce((sum, [pid, , kb]) => (inTree.has(pid!) ? sum + kb! : sum), 0) / 1024;
}

/** Samples a process and everything it started. The function it returns stops, and gives the peak in MB. */
export function watchMemory(rootPid: number): () => Promise<number> {
  const stopping = new AbortController();
  const peak = (async () => {
    let highest = 0;
    while (!stopping.signal.aborted) {
      const { stdout } = await run('ps', ['-axo', 'pid=,ppid=,rss='], { maxBuffer: 2 ** 24, timeout: PS_TIMEOUT_MS });
      highest = Math.max(highest, treeMemoryMB(stdout, rootPid));
      await sleep(SAMPLE_EVERY_MS);
    }
    return highest;
  })();
  return () => {
    stopping.abort();
    return peak;
  };
}
