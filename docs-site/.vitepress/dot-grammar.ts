/**
 * DOT for the highlighter: Shiki has no grammar for it. This is the grammar of the VS Code
 * extension (EPL-2.0, from dot-engine), so that a page and the editor colour a text alike.
 *
 * Code review: relative import from packages/vscode with no declared dependency. Revisit if
 * that grammar moves or docs-site is built outside the workspace.
 */
import type { LanguageRegistration } from 'shiki';
import grammar from '../../packages/vscode/syntaxes/dot.tmLanguage.json';

export const dotLang = { ...grammar, aliases: ['graphviz', 'gv'] } satisfies LanguageRegistration;
