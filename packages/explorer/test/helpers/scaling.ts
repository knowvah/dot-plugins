const GROWTH = 4;
/** Linear work takes about 4 times as long at 4 times the size, and quadratic work 16 times. */
const MAX_RATIO = 9;
/** Other work on the machine only ever adds time, so with enough rounds the best times are close to the truth. */
const ROUNDS = 40;
/** A slow machine stops here, well before the test runs out of time. Its samples are longer, so it needs fewer. */
const MAX_MS = 1_500;
const MIN_ROUNDS = 5;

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
  let [bestSmall, bestLarge] = [Infinity, Infinity];
  // Judge only at the end: until the code is compiled, the small size looks slower than it is.
  const start = performance.now();
  for (let round = 0; round < ROUNDS; round++) {
    if (round >= MIN_ROUNDS && performance.now() - start > MAX_MS) break;
    bestSmall = Math.min(bestSmall, timeOf(small));
    bestLarge = Math.min(bestLarge, timeOf(large));
  }
  return bestLarge / bestSmall < MAX_RATIO;
}
