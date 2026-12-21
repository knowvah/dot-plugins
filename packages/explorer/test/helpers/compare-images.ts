import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import pixelmatch from 'pixelmatch';
import { PNG } from 'pngjs';

const browserTestFile = (path: string) => fileURLToPath(new URL(`../browser/${path}`, import.meta.url));
export const BASELINES_DIR = browserTestFile('baselines');
/** Ignored by git. */
export const FAILURES_DIR = browserTestFile('failures');
/** A moved dot changes about 40 pixels, so this leaves room for rounding and nothing more. */
export const MAX_CHANGED_PIXELS = 10;

export interface Comparison {
  changed: number;
  /** A PNG with the changed pixels marked. Null if the sizes differ. */
  difference: Buffer | null;
}

export function compareImages(actual: Buffer, expected: Buffer): Comparison {
  const a = PNG.sync.read(actual);
  const b = PNG.sync.read(expected);
  const { width, height } = a;
  if (width !== b.width || height !== b.height) return { changed: Infinity, difference: null };
  const marked = new PNG({ width, height });
  const changed = pixelmatch(a.data, b.data, marked.data, width, height, { includeAA: true });
  return { changed, difference: PNG.sync.write(marked) };
}

/** Compares with the saved image, or saves a new one if `update` is set. */
export async function checkBaseline(name: string, actual: Buffer, update: boolean): Promise<void> {
  const baseline = join(BASELINES_DIR, `${name}.png`);
  if (update) {
    await mkdir(BASELINES_DIR, { recursive: true });
    return writeFile(baseline, actual);
  }
  const { changed, difference } = compareImages(actual, await readFile(baseline));
  if (changed <= MAX_CHANGED_PIXELS) return;
  await mkdir(FAILURES_DIR, { recursive: true });
  await writeFile(join(FAILURES_DIR, `${name}-actual.png`), actual);
  if (difference) await writeFile(join(FAILURES_DIR, `${name}-difference.png`), difference);
  throw new Error(`${name}: ${changed} pixels differ from the baseline. See ${FAILURES_DIR}`);
}
