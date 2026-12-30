// SPDX-License-Identifier: MIT
/** The outline in VS Code: the graph, its clusters and subgraphs, and each node, as document symbols. */
import { outline, type OutlineEntry, type OutlineKind } from '@knowvah/dot-language';
import * as vscode from 'vscode';
import type { DocumentModels, Guard } from './documents.js';

const FEATURE = 'outline';
/** What a graph or node named `""` is listed as: VS Code refuses a symbol without a name. */
const EMPTY_NAME = '""';

/** A member of `vscode.SymbolKind`. */
export type SymbolKindName = 'Module' | 'Namespace' | 'Variable';

const KINDS: Readonly<Record<OutlineKind, SymbolKindName>> = {
  graph: 'Module',
  cluster: 'Namespace',
  subgraph: 'Namespace',
  node: 'Variable',
};

/** A document symbol as plain data. `selection` is the name, inside `whole`; both are offsets in the text. */
export interface PlainSymbol {
  readonly name: string;
  readonly kind: SymbolKindName;
  readonly whole: readonly [start: number, end: number];
  readonly selection: readonly [start: number, end: number];
  readonly children: readonly PlainSymbol[];
}

export function toSymbols(entries: readonly OutlineEntry[]): PlainSymbol[] {
  return entries.map(({ kind, name, start, end, rangeStart, rangeEnd, children }) => ({
    name: name === '' ? EMPTY_NAME : name,
    kind: KINDS[kind],
    whole: [rangeStart, rangeEnd],
    selection: [start, end],
    children: toSymbols(children),
  }));
}

export class DotSymbolProvider implements vscode.DocumentSymbolProvider {
  constructor(
    private readonly models: DocumentModels,
    private readonly guard: Guard,
  ) {}

  provideDocumentSymbols(document: vscode.TextDocument): vscode.DocumentSymbol[] {
    return this.guard.run(FEATURE, [], () => {
      const model = this.models.of(document);
      const range = ([start, end]: readonly [number, number]) =>
        new vscode.Range(document.positionAt(start), document.positionAt(end));
      const symbol = ({ name, kind, whole, selection, children }: PlainSymbol): vscode.DocumentSymbol => {
        const made = new vscode.DocumentSymbol(name, '', vscode.SymbolKind[kind], range(whole), range(selection));
        made.children = children.map(symbol);
        return made;
      };
      return model === null ? [] : toSymbols(outline(model)).map(symbol);
    });
  }
}
