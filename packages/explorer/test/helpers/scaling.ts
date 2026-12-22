const GROWTH = 4;
/** Linear work takes about 4 times as long at 4 times the size, and quadratic work 16 times. */
const MAX_RATIO = 9;
const MIN_ROUNDS = 5;
/** Other work on the machine only ever adds time, so more rounds bring the best times closer to the truth. */
const MAX_ROUNDS = 60;

function timeOf(work: () => unknown): number {
  const start = performance.now();
  work();
  return performance.now() - start;
}

/**
 * Keep the work small: CI takes several times as long as a laptop, and coverage slows it further.
 * Doubles the size twice and compares best times, so it does not depend on machine speed. The sizes
 * take turns, so a busy moment does not fall on one of them alone.
 */
export function growsLinearly(size: number, prepare: (size: number) => () => unknown): boolean {
  const small = prepare(size);
  const large = prepare(size * GROWTH);
  for (let i = 0; i < MIN_ROUNDS; i++) small(); // Warm up the compiler.
  let [bestSmall, bestLarge] = [Infinity, Infinity];
  for (let round = 1; round <= MAX_ROUNDS; round++) {
    bestSmall = Math.min(bestSmall, timeOf(small));
    bestLarge = Math.min(bestLarge, timeOf(large));
    if (round >= MIN_ROUNDS && bestLarge / bestSmall < MAX_RATIO) return true;
  }
  return false;
}
