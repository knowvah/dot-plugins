// SPDX-License-Identifier: MIT
/** Hover in VS Code: the facts of an attribute as Markdown, with a link to the docs in the editor's language. */
import { docsUrl, hoverAt, table, type HoverFacts } from '@knowvah/dot-language';
import * as vscode from 'vscode';
import type { DocumentModels, Guard } from './documents.js';

const FEATURE = 'hover';
const WORKS = 'works';
const LIST_SEPARATOR = ', ';
/** Two spaces before the line end: the next fact starts a new line of the same paragraph. */
const LINE_BREAK = '  \n';
const PARAGRAPH_BREAK = '\n\n';
/** The characters that Markdown would read as markup inside a fact. */
const MARKUP = /[\\`*_<>[\]#|~]/g;

const plain = (text: string): string => text.replace(MARKUP, '\\$&');
const capitalized = (word: string): string => `${word.charAt(0).toUpperCase()}${word.slice(1)}`;

/** The lines "Applies to", "Values" or "Type", "Default" and "Engines"; a fact the table lacks has no line. */
function factLines({ appliesTo, values, type, default: initial, engines }: HoverFacts): string[] {
  const facts: [label: string, value: string | null][] = [
    ['Applies to', appliesTo.join(LIST_SEPARATOR)],
    values === null ? ['Type', type] : ['Values', values.join(LIST_SEPARATOR)],
    ['Default', initial],
    ['Engines', typeof engines === 'string' ? engines : engines.join(LIST_SEPARATOR)],
  ];
  return facts.flatMap(([label, value]) => (value === null ? [] : [`**${label}:** ${plain(value)}`]));
}

/** The note, after the status when dot-engine does not fully support the attribute. */
function noteParagraph({ status, note }: HoverFacts): string[] {
  if (note === null) return status === WORKS ? [] : [`**${capitalized(status)}.**`];
  return [status === WORKS ? plain(note) : `**${capitalized(status)}:** ${plain(note)}`];
}

/**
 * The hover text of an attribute. `language` is the editor's display language; the link goes to the docs in
 * that language when it is one of `locales`, the languages dot-engine's docs have besides English.
 */
export function hoverMarkdown(
  facts: HoverFacts,
  language: string,
  locales: readonly string[] = table.docsLocales,
): string {
  const paragraphs = [
    `### \`${facts.name}\``,
    factLines(facts).join(LINE_BREAK),
    ...noteParagraph(facts),
    `[Documentation](${docsUrl(facts.url, language, locales)})`,
  ];
  return paragraphs.join(PARAGRAPH_BREAK);
}

export class DotHoverProvider implements vscode.HoverProvider {
  constructor(
    private readonly models: DocumentModels,
    private readonly guard: Guard,
  ) {}

  provideHover(document: vscode.TextDocument, position: vscode.Position): vscode.Hover | undefined {
    return this.guard.run(FEATURE, undefined, () => {
      const model = this.models.of(document);
      const hover = model === null ? null : hoverAt(model, document.offsetAt(position));
      if (hover === null) return undefined;
      const range = new vscode.Range(document.positionAt(hover.start), document.positionAt(hover.end));
      return new vscode.Hover(new vscode.MarkdownString(hoverMarkdown(hover.facts, vscode.env.language)), range);
    });
  }
}
