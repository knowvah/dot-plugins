// SPDX-License-Identifier: EPL-2.0
/**
 * How a translated page is kept with its English page. Its front matter records
 * `sourceHash`, the SHA-256 of the English page that it was made from. When the English page
 * changes, the two are not equal any more, and the translation is out of date.
 */
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';

/** The same for a file with the line ends of Windows, as a checkout there may have. */
export const hashSource = (path: string): string =>
  createHash('sha256').update(readFileSync(path, 'utf8').replaceAll('\r\n', '\n')).digest('hex');

/** The front matter of a page without its `---` lines, and what comes after it. */
export function splitFrontMatter(markdown: string): { front: string; body: string } {
  const match = /^---\r?\n([\s\S]*?)\r?\n---[ \t]*(?:\r?\n|$)/.exec(markdown);
  return match ? { front: match[1]!, body: markdown.slice(match[0].length) } : { front: '', body: markdown };
}

/** The `sourceHash` in the front matter of a page, if there is one. */
export function parseSourceHash(markdown: string): string | undefined {
  const { front } = splitFrontMatter(markdown);
  return /^sourceHash:\s*["']?([0-9a-f]{64})["']?\s*$/m.exec(front)?.[1];
}
