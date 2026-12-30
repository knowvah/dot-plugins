// SPDX-License-Identifier: MIT
/** Folding in VS Code: the folds of `@knowvah/dot-language`, with the line of a closing bracket left in view. */
import { folds, type Fold } from '@knowvah/dot-language';
import * as vscode from 'vscode';
import type { DocumentModels, Guard } from './documents.js';

const FEATURE = 'folding';
/** A line that starts with the bracket that closes a block or a list. */
const CLOSER_LINE = /^\s*[}\]]/;

/**
 * The folds as VS Code hides them: the lines after the first, down to the last. When the last line starts
 * with the closing bracket it stays in view, as in other languages, and `] [` on one line can then end one
 * fold and start the next. A fold with nothing left to hide is dropped.
 */
export function toFoldingRanges(found: readonly Fold[], lineText: (line: number) => string): Fold[] {
  return found
    .map(([start, end]): Fold => [start, CLOSER_LINE.test(lineText(end)) ? end - 1 : end])
    .filter(([start, end]) => end > start);
}

export class DotFoldingProvider implements vscode.FoldingRangeProvider {
  constructor(
    private readonly models: DocumentModels,
    private readonly guard: Guard,
  ) {}

  provideFoldingRanges(document: vscode.TextDocument): vscode.FoldingRange[] {
    return this.guard.run(FEATURE, [], () => {
      const model = this.models.of(document);
      if (model === null) return [];
      const ranges = toFoldingRanges(folds(model), (line) => document.lineAt(line).text);
      return ranges.map(([start, end]) => new vscode.FoldingRange(start, end));
    });
  }
}
