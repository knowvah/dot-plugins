/**
 * The uses of a node, and the edits that rename it. `a` and `"a"` are one node, known in the whole text;
 * a port is not part of the name; an HTML-like name is left alone.
 */
import { idText, quoteIfNeeded } from './ids.js';
import type { DotModel, NodeOccurrence } from './model.js';

export interface TextRange {
  readonly start: number;
  readonly end: number;
}

/** Replace the text from `start` to `end` with `text`. */
export interface TextEdit extends TextRange {
  readonly text: string;
}

export interface NodeOccurrences {
  /** The text of the node's name, without quotes. */
  readonly name: string;
  /** Every place the node is written, in the order of the text. The first is where "go to" leads. */
  readonly ranges: readonly TextRange[];
}

/**
 * Why a rename gives no edits: the cursor is not on a node; the new name is empty; or the new name cannot be
 * written in DOT (a backslash right before a quote or a line end, or at the end of the name).
 */
export const RENAME_ERRORS = ['not-a-node', 'empty-name', 'invalid-name'] as const;

export type RenameError = (typeof RENAME_ERRORS)[number];

export type RenameResult =
  | { readonly edits: readonly TextEdit[]; readonly error?: undefined }
  | { readonly error: RenameError; readonly edits?: undefined };

/** The occurrence the cursor is in. A cursor right before or right after a name is in it. */
function occurrenceAt({ nodes }: DotModel, offset: number): NodeOccurrence | undefined {
  return nodes.find(({ start, end }) => start <= offset && offset <= end);
}

/**
 * The node at `offset` and every place it is written, or null when the cursor is not on a node. A port, a
 * compass point, a keyword, an attribute's name or value and a subgraph's name are not nodes, and a node
 * whose name is an HTML-like string is left alone.
 */
export function occurrencesAt(model: DotModel, offset: number): NodeOccurrences | null {
  const at = occurrenceAt(model, offset);
  if (at === undefined || at.html) return null;
  const same = model.nodes.filter(({ name, html }) => !html && name === at.name);
  return { name: at.name, ranges: same.map(({ start, end }) => ({ start, end })) };
}

/** True when `name` reads back as itself once it is written with the quotes it needs. */
function canBeWritten(name: string): boolean {
  return idText(quoteIfNeeded(name)) === name;
}

/**
 * The edits that rename the node at `offset` to `newName`: one per occurrence, each writing the new name
 * with quotes when it needs them. An error and no edits when there is nothing to rename or the name is unfit.
 */
export function renameEdits(model: DotModel, offset: number, newName: string): RenameResult {
  const found = occurrencesAt(model, offset);
  if (found === null) return { error: 'not-a-node' };
  if (newName === '') return { error: 'empty-name' };
  if (!canBeWritten(newName)) return { error: 'invalid-name' };
  const text = quoteIfNeeded(newName);
  return { edits: found.ranges.map(({ start, end }) => ({ start, end, text })) };
}
