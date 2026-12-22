import { describe, expect, it } from 'vitest';
import { waitForLowLoad } from '../bench/load.js';
import { treeMemoryMB } from '../bench/memory.js';
import {
  type Best, bestInteraction, bestOf, findInteractionProblems, findProblems, formatInteraction, formatRow, frameStats,
  lastRecorded, type Run,
} from '../bench/report.js';

const MINUTE = 60_000;
const HALF_HOUR = 30 * MINUTE;

function fakeMachine(loads: number[]) {
  let now = 0;
  let reads = 0;
  const deps = {
    readLoad: () => loads[Math.min(reads++, loads.length - 1)]!,
    now: () => now,
    sleep: async (ms: number) => void (now += ms),
    log: () => {},
  };
  return { deps, elapsed: () => now };
}

describe('waiting for a quiet machine', () => {
  it('starts at once when the load is below 4', async () => {
    const machine = fakeMachine([3.9]);
    expect(await waitForLowLoad(0, machine.deps)).toBe(3.9);
  });

  it('refuses to start on a busy machine, and names the reading', async () => {
    const machine = fakeMachine([4]);
    await expect(waitForLowLoad(0, machine.deps)).rejects.toThrow('The 1-minute load is 4.00 and must be below 4');
    expect(machine.elapsed()).toBe(0);
  });

  it('waits until the load drops', async () => {
    const machine = fakeMachine([9, 4, 2]);
    expect(await waitForLowLoad(HALF_HOUR, machine.deps)).toBe(2);
  });

  it('gives up in the end', async () => {
    const machine = fakeMachine([12]);
    await expect(waitForLowLoad(HALF_HOUR, machine.deps)).rejects.toThrow('The 1-minute load is 12.00');
    expect(machine.elapsed()).toBe(HALF_HOUR);
  });
});

it('adds up the memory of a process and everything it started', () => {
  // The grandchild is listed before its parent. Process 9 is unrelated.
  expect(treeMemoryMB('  3 2 1024\n 1 0 2048\n 2 1 1024\n 9 0 4096\n', 1)).toBe(4);
});

it('averages frames over elapsed time and takes the mean of the slowest 1%', () => {
  const times = [0];
  // 198 frames of 10 ms, one of 50 and one of 70: 2100 ms for 200 frames.
  for (let i = 0; i < 200; i++) times.push(times.at(-1)! + (i === 20 ? 50 : i === 90 ? 70 : 10));
  const { fps, slowestMs } = frameStats(times);
  expect(fps).toBeCloseTo(200 / 2.1, 6);
  expect(slowestMs).toBe(60);
});

const run = (changes: Partial<Run> = {}): Run => ({ firstViewMs: 500, fps: 60, slowestMs: 18, memoryMB: 800, load: 1, ...changes });

it('reports the best speeds, but the highest memory and load', () => {
  const runs = [run({ firstViewMs: 400, memoryMB: 900 }), run({ fps: 58, slowestMs: 17, load: 3 })];
  expect(bestOf(runs)).toEqual({ firstViewMs: 400, fps: 60, slowestMs: 17, memoryMB: 900, load: 3 });
});

describe('judging a result', () => {
  const good: Best = run();

  it('accepts one that meets its targets', () => {
    expect(findProblems('4elt', good, undefined)).toEqual([]);
    expect(findProblems('world', run({ firstViewMs: 8_000, fps: 30 }), undefined)).toEqual([]);
  });

  it('names each missed target', () => {
    expect(findProblems('4elt', run({ firstViewMs: 2_001, fps: 59.4 }), undefined)).toEqual([
      '4elt: first view 2.00 s misses the target of 2 s',
      '4elt: 59.4 fps misses the target of 59.5',
    ]);
  });

  it('names whatever is more than 20% worse than last time', () => {
    const slower = run({ firstViewMs: 601, slowestMs: 21, memoryMB: 961 });
    expect(findProblems('4elt', slower, good)).toEqual([
      '4elt: first view is 20% worse than the last recorded result',
      '4elt: peak memory is 20% worse than the last recorded result',
    ]);
    expect(findProblems('world', run({ fps: 45 }), good)).toEqual([
      'world: average fps is 25% worse than the last recorded result',
    ]);
  });
});

it('reads back the newest recorded row for a graph', () => {
  const best = run({ firstViewMs: 380, slowestMs: 18.7, memoryMB: 1_425, load: 2.5 });
  const text = ['# Title', formatRow('world', best), formatRow('4elt', run()), formatRow('world', run())].join('\n');
  expect(lastRecorded(text, 'world')).toEqual(best);
  expect(lastRecorded('# Nothing yet\n', 'world')).toBeUndefined();
});

describe('searching and selecting', () => {
  const GOOD = { searchMs: 40, pickMs: 30, fps: 60, slowestMs: 18 };

  it('takes the best of each and formats it', () => {
    const best = bestInteraction([{ ...GOOD, searchMs: 90 }, { ...GOOD, fps: 50, slowestMs: 30 }]);
    expect(best).toEqual(GOOD);
    expect(formatInteraction('world', best)).toBe('| world | 40 | 30 | 60.0 | 18.0 |');
  });

  it('names each missed target', () => {
    expect(findInteractionProblems('4elt', GOOD)).toEqual([]);
    expect(findInteractionProblems('4elt', { ...GOOD, searchMs: 101, pickMs: 250, fps: 41 })).toEqual([
      '4elt: a search took 101 ms, over the target of 100 ms',
      '4elt: a click took 250 ms, over the target of 100 ms',
      '4elt: 41.0 fps with every node highlighted misses the target of 59.5',
    ]);
    expect(findInteractionProblems('world', { ...GOOD, fps: 41 })).toEqual([]);
  });
});
