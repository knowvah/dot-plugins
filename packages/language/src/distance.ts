/**
 * "Did you mean": the known name nearest to an unknown one. Both editors use the same rule, so both offer
 * the same fix.
 */

/** The largest edit distance at which a name is still offered. */
export const MAX_DISTANCE = 2;

/** True when the two characters that end at `row` in `a` and at `column` in `b` are the same pair, swapped. */
function isSwap(a: string, row: number, b: string, column: number): boolean {
  return row > 1 && column > 1 && a[row - 1] === b[column - 2] && a[row - 2] === b[column - 1];
}

/**
 * One row of the table: the distances from the first `row` characters of `a` to every prefix of `b`.
 * `rows` holds the two rows before it, the nearer one last.
 */
function nextRow(rows: readonly [number[], number[]], a: string, row: number, b: string): number[] {
  const [beforePrevious, previous] = rows;
  const current = [row];
  for (let column = 1; column <= b.length; column++) {
    const cost = a[row - 1] === b[column - 1] ? 0 : 1;
    const edits = [
      (previous[column] as number) + 1,
      (current[column - 1] as number) + 1,
      (previous[column - 1] as number) + cost,
    ];
    if (isSwap(a, row, b, column)) edits.push((beforePrevious[column - 2] as number) + 1);
    current.push(Math.min(...edits));
  }
  return current;
}

/**
 * How many edits turn `a` into `b`. An edit inserts, deletes or replaces one character, or swaps two that
 * stand side by side: `widht` is one edit from `width`. This is the "optimal string alignment" distance;
 * plain Levenshtein counts a swap as two and so puts `weight` as near to `widht` as `width`.
 */
export function distance(a: string, b: string): number {
  let rows: [number[], number[]] = [[], Array.from({ length: b.length + 1 }, (_, column) => column)];
  for (let index = 1; index <= a.length; index++) rows = [rows[1], nextRow(rows, a, index, b)];
  return rows[1][b.length] as number;
}

/**
 * The candidate nearest to `name`, letter case ignored, at a distance of `max` at most; null when there is
 * none. Of several at the same distance, the first in the order of `candidates` wins.
 */
export function nearest(name: string, candidates: readonly string[], max: number = MAX_DISTANCE): string | null {
  const wanted = name.toLowerCase();
  let best: string | null = null;
  let bestDistance = max + 1;
  for (const candidate of candidates) {
    // The distance is never less than the difference in length.
    if (Math.abs(candidate.length - wanted.length) >= bestDistance) continue;
    const found = distance(wanted, candidate.toLowerCase());
    if (found < bestDistance) {
      best = candidate;
      bestDistance = found;
    }
  }
  return best;
}
