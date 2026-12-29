// SPDX-License-Identifier: MIT
/**
 * From the class the IDE's Markdown preview gives a code block, back to the fence's info string.
 *
 * The IDE writes ` ```dot engine=neato ` as `<code class="language-dot-engine=neato">`: the words of the info
 * string joined by hyphens. `parseFenceInfo` of `@knowvah/dot-core` wants them apart again.
 */

const PREFIX = 'language-';
/** The one word of a fence's info that holds a hyphen itself. */
const NO_RENDER = 'no-render';
/** Stands in for it while the other hyphens are turned back. A class name cannot hold a space, so neither can this clash. */
const HELD = '\u0000';

/** The info string of the block with this `class` attribute. Undefined when the block names no language. */
export function fenceInfoFromClass(className: string): string | undefined {
  const token = className.split(/\s+/).find((name) => name.startsWith(PREFIX) && name.length > PREFIX.length);
  if (token === undefined) return undefined;
  return token.slice(PREFIX.length).replaceAll(NO_RENDER, HELD).replaceAll('-', ' ').replaceAll(HELD, NO_RENDER);
}
