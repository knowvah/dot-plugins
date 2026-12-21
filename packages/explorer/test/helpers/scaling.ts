const GROWTH = 4;
/** Linear work takes about 4 times as long at 4 times the size, and quadratic work 16 times. */
const MAX_RATIO = 9;
const RUNS = 5;

function bestTime(work: () => unknown): number {
  let best = Infinity;
  for (let i = 0; i < RUNS; i++) {
    const start = performance.now();
    work();
    best = Math.min(best, performance.now() - start);
  }
  return best;
}

/**
 * Keep the work small: CI takes several times as long as a laptop, and coverage slows it further.
 * Doubles the size twice and compares best times, so it does not depend on machine speed.
 */
export function growsLinearly(size: number, prepare: (size: number) => () => unknown): boolean {
  const small = prepare(size);
  const large = prepare(size * GROWTH);
  bestTime(small); // Warm up the compiler.
  return bestTime(large) / bestTime(small) < MAX_RATIO;
}
