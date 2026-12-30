/**
 * Reads the shared fixture cases in `packages/language/fixtures`. The Kotlin tests of the JetBrains plugin
 * read the same files; `fixtures/README.md` states the format.
 */
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

/** The folder that holds one folder per fixture kind. */
export const FIXTURES_ROOT = fileURLToPath(new URL('../../fixtures', import.meta.url));

/** How a cursor is written in a `.gv` fixture. */
export const CARET = '<caret>';

const SOURCE_SUFFIX = '.gv';
const AFTER_SUFFIX = `.after${SOURCE_SUFFIX}`;

export interface FixtureCase<T> {
  /** The file name without `.gv`. */
  name: string;
  /** The DOT text, without the caret marker. */
  text: string;
  /** Where the marker was, or null when the case has none. */
  caret: number | null;
  /** The parsed `<case>.json`. */
  expected: T;
  /** The text of `<case>.after.gv`, or null when the case has none. */
  after: string | null;
}

function splitCaret(source: string, label: string): Pick<FixtureCase<unknown>, 'text' | 'caret'> {
  const caret = source.indexOf(CARET);
  if (caret < 0) return { text: source, caret: null };
  const text = source.slice(0, caret) + source.slice(caret + CARET.length);
  if (text.includes(CARET)) throw new Error(`Fixture ${label} has more than one ${CARET}`);
  return { text, caret };
}

function readCase<T>(folder: string, kind: string, name: string): FixtureCase<T> {
  const label = `${kind}/${name}${SOURCE_SUFFIX}`;
  const jsonPath = join(folder, `${name}.json`);
  if (!existsSync(jsonPath)) throw new Error(`Fixture ${label} has no ${name}.json beside it`);
  const afterPath = join(folder, `${name}${AFTER_SUFFIX}`);
  return {
    name,
    ...splitCaret(readFileSync(join(folder, `${name}${SOURCE_SUFFIX}`), 'utf8'), label),
    expected: JSON.parse(readFileSync(jsonPath, 'utf8')) as T,
    after: existsSync(afterPath) ? readFileSync(afterPath, 'utf8') : null,
  };
}

/** Every case of `kind`, in the order of the names. `T` is the shape of the kind's JSON file. */
export function cases<T = unknown>(kind: string, root: string = FIXTURES_ROOT): FixtureCase<T>[] {
  const folder = join(root, kind);
  if (!existsSync(folder)) throw new Error(`No fixture folder for kind "${kind}" in ${root}`);
  return readdirSync(folder)
    .filter((file) => file.endsWith(SOURCE_SUFFIX) && !file.endsWith(AFTER_SUFFIX))
    .map((file) => file.slice(0, -SOURCE_SUFFIX.length))
    .sort()
    .map((name) => readCase<T>(folder, kind, name));
}
