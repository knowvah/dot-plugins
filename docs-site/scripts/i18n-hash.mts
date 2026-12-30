// SPDX-License-Identifier: EPL-2.0
/**
 * Prints the `sourceHash` for the front matter of a translated page:
 *
 *   node scripts/i18n-hash.mts pages/examples.md
 */
import { hashSource } from '../.vitepress/source-hash.ts';
import { whenRun } from './run.mts';

export function main([page]: readonly string[] = process.argv.slice(2)): void {
  if (page) {
    // Code review: a page that does not exist ends in a raw ENOENT trace. Revisit if translators
    // report it as confusing.
    console.log(hashSource(page));
  } else {
    console.error('usage: i18n-hash.mts <English page>');
    process.exitCode = 2;
  }
}

whenRun(import.meta, main);
