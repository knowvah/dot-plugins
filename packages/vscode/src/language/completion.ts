// SPDX-License-Identifier: MIT
/** Completion in VS Code: the items of `@knowvah/dot-language`, each with the kind the list shows it as. */
import { colorText, completionsAt, table, type Completion, type CompletionKind, type Rgba } from '@knowvah/dot-language';
import * as vscode from 'vscode';
import type { Guard } from './documents.js';
import { isWithinLimit } from './limits.js';

/** The characters after which the list opens without being asked. */
export const COMPLETION_TRIGGERS = ['=', '[', ',', ':', '>', '-'] as const;
const FEATURE = 'completion';

/** A member of `vscode.CompletionItemKind`. */
export type ItemKindName = 'Keyword' | 'Property' | 'EnumMember' | 'Color' | 'Variable' | 'Constant';

const KINDS: Readonly<Record<CompletionKind, ItemKindName>> = {
  keyword: 'Keyword',
  attribute: 'Property',
  value: 'EnumMember',
  node: 'Variable',
  compass: 'Constant',
};

/** A completion item as plain data. `detail` is the colour of a colour name, which the list draws beside it. */
export interface PlainCompletionItem {
  readonly label: string;
  readonly kind: ItemKindName;
  readonly detail?: string;
}

const { x11 } = table.colors;
const isColorName = ({ label }: Completion): boolean => Object.hasOwn(x11, label);

/**
 * The items for the list. The values are colours when every one of them is a colour name: `style` also has
 * `invis`, which is a colour name too, and its values are not colours.
 */
export function toCompletionItems(completions: readonly Completion[]): PlainCompletionItem[] {
  const colors = completions.length > 0 && completions.every((item) => item.kind === 'value' && isColorName(item));
  if (!colors) return completions.map(({ label, kind }) => ({ label, kind: KINDS[kind] }));
  return completions.map(({ label }) => ({ label, kind: 'Color', detail: colorText(x11[label] as Rgba) }));
}

export class DotCompletionProvider implements vscode.CompletionItemProvider {
  constructor(private readonly guard: Guard) {}

  provideCompletionItems(document: vscode.TextDocument, position: vscode.Position): vscode.CompletionItem[] {
    return this.guard.run(FEATURE, [], () => {
      const text = document.getText();
      if (!isWithinLimit(text)) return [];
      return toCompletionItems(completionsAt(text, document.offsetAt(position))).map(({ label, kind, detail }) => {
        const item = new vscode.CompletionItem(label, vscode.CompletionItemKind[kind]);
        if (detail !== undefined) item.detail = detail;
        return item;
      });
    });
  }
}
