import { vi } from 'vitest';

/** Replaces the browser's frames with ones a test runs by hand. Undo with `vi.unstubAllGlobals()`. */
export function stubFrames() {
  let waiting = new Map<number, (now: number) => void>();
  let now = 1000;
  let last = 0;
  vi.stubGlobal('requestAnimationFrame', (callback: (now: number) => void) => {
    waiting.set(++last, callback);
    return last;
  });
  vi.stubGlobal('cancelAnimationFrame', (id: number) => waiting.delete(id));
  return {
    isIdle: () => waiting.size === 0,
    /** Runs frames that are `every` milliseconds apart, for `total` milliseconds. */
    run(total: number, every = 10) {
      for (let passed = 0; passed < total; passed += every) {
        now += every;
        const due = waiting;
        waiting = new Map();
        for (const callback of due.values()) callback(now);
      }
    },
  };
}

/** Whether the reader asked their system for less motion. */
export const stubReducedMotion = (matches: boolean) => vi.stubGlobal('matchMedia', () => ({ matches }));
