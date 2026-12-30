// SPDX-License-Identifier: EPL-2.0
/**
 * The words that the graphs on the pages show, also in comments. Those in `SAMPLE_TEXTS` are
 * translated, each in the `samples` of a language module; those in `KEPT` are the same in
 * every language. A test finds a word that is in neither list, and the type check a
 * translation that is missing.
 */
export const SAMPLE_TEXTS = [
  'write', 'build', 'publish', 'try again', 'hub', 'one', 'two', 'three', 'four',
  'from left to right', 'text', 'drawing',
] as const;

export type SampleWords = Readonly<Record<(typeof SAMPLE_TEXTS)[number], string>>;

/** Names and code. */
export const KEPT: readonly string[] = [];
