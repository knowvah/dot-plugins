// SPDX-License-Identifier: MIT
/** The size above which the language features stay silent: they would parse the file on every keystroke. */

/** The largest document, in UTF-8 bytes, that gets checks, completion, navigation, hover and colours. */
export const MAX_LANGUAGE_BYTES = 2_500_000;
/** A UTF-16 code unit is at most three bytes in UTF-8; a pair of two units is four. */
const MAX_BYTES_PER_UNIT = 3;

/** True when `text` is at most `MAX_LANGUAGE_BYTES` long. Counts the bytes only when the length cannot tell. */
export function isWithinLimit(text: string): boolean {
  if (text.length > MAX_LANGUAGE_BYTES) return false;
  if (text.length * MAX_BYTES_PER_UNIT <= MAX_LANGUAGE_BYTES) return true;
  return Buffer.byteLength(text, 'utf8') <= MAX_LANGUAGE_BYTES;
}
