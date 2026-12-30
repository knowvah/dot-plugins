// SPDX-License-Identifier: MIT
/**
 * Nodes in VS Code: go to the first use of a node, find and highlight every use, and rename them all. A
 * node has no declaration in DOT; every place its name is written is a use, and the first is where "go to"
 * leads.
 */
import {
  occurrencesAt,
  renameEdits,
  type NodeOccurrences,
  type RenameError,
  type TextRange,
} from '@knowvah/dot-language';
import * as vscode from 'vscode';
import type { DocumentModels, Guard } from './documents.js';

const FEATURE = 'navigation';
const TOO_LARGE = 'This file is too large for the DOT language features.';
const RENAME_FAILED = 'The rename failed. The "DOT Language" output has the error.';

/** What the rename box says when it cannot rename. */
export const RENAME_MESSAGES: Readonly<Record<RenameError, string>> = {
  'not-a-node': 'Only a node can be renamed. Put the cursor on the name of a node.',
  'empty-name': 'A node needs a name.',
  'invalid-name': 'DOT cannot write this name: it has a backslash before a quote or at its end.',
};

/** The occurrence the cursor is in, and the name to show in the rename box: the node's name without quotes. */
export function renameTarget(found: NodeOccurrences, offset: number): { range: TextRange; placeholder: string } {
  const range = found.ranges.find(({ start, end }) => start <= offset && offset <= end) as TextRange;
  return { range, placeholder: found.name };
}

type Document = vscode.TextDocument;
type Asked = [document: Document, position: vscode.Position];

export class DotNavigationProvider
  implements vscode.DefinitionProvider, vscode.ReferenceProvider, vscode.DocumentHighlightProvider, vscode.RenameProvider
{
  constructor(
    private readonly models: DocumentModels,
    private readonly guard: Guard,
  ) {}

  private rangeOf(document: Document, { start, end }: TextRange): vscode.Range {
    return new vscode.Range(document.positionAt(start), document.positionAt(end));
  }

  /** The range of every use of the node at `position`; none when there is no node there. */
  private uses(...[document, position]: Asked): vscode.Range[] {
    return this.guard.run(FEATURE, [], () => {
      const model = this.models.of(document);
      const found = model === null ? null : occurrencesAt(model, document.offsetAt(position));
      return (found?.ranges ?? []).map((range) => this.rangeOf(document, range));
    });
  }

  provideDefinition(...asked: Asked): vscode.Location | undefined {
    const [first] = this.uses(...asked);
    return first === undefined ? undefined : new vscode.Location(asked[0].uri, first);
  }

  provideReferences(...asked: Asked): vscode.Location[] {
    return this.uses(...asked).map((range) => new vscode.Location(asked[0].uri, range));
  }

  provideDocumentHighlights(...asked: Asked): vscode.DocumentHighlight[] {
    return this.uses(...asked).map((range) => new vscode.DocumentHighlight(range));
  }

  /** What `work` gives. When it gives a message instead, or fails, that is thrown for the rename box to show. */
  private orThrow<T extends object>(work: () => T | string): T {
    const result = this.guard.run<T | string>(FEATURE, RENAME_FAILED, work);
    if (typeof result === 'string') throw new Error(result);
    return result;
  }

  /** The name under the cursor for the rename box. Throws when there is no node there. */
  prepareRename(...[document, position]: Asked): { range: vscode.Range; placeholder: string } {
    const offset = document.offsetAt(position);
    const { range, placeholder } = this.orThrow(() => {
      const model = this.models.of(document);
      if (model === null) return TOO_LARGE;
      const found = occurrencesAt(model, offset);
      return found === null ? RENAME_MESSAGES['not-a-node'] : renameTarget(found, offset);
    });
    return { range: this.rangeOf(document, range), placeholder };
  }

  /** The edits of a rename, in this document only. Throws when the name cannot be used. */
  provideRenameEdits(document: Document, position: vscode.Position, newName: string): vscode.WorkspaceEdit {
    const edits = this.orThrow(() => {
      const model = this.models.of(document);
      if (model === null) return TOO_LARGE;
      const result = renameEdits(model, document.offsetAt(position), newName);
      return result.edits === undefined ? RENAME_MESSAGES[result.error] : result.edits;
    });
    const edit = new vscode.WorkspaceEdit();
    for (const { text, ...range } of edits) edit.replace(document.uri, this.rangeOf(document, range), text);
    return edit;
  }
}
