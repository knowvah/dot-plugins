// SPDX-License-Identifier: EPL-2.0
/**
 * What a live sample needs to draw and to highlight. It is large, almost all of it dot-engine,
 * so use-dot-editor.ts imports it only when a sample comes near the window.
 */
// Client-side DOT syntax highlighting, reusing the SAME grammar the docs code
// blocks use (single source of truth). Shiki runs in the browser here over a
// transparent-textarea overlay with its pure-JS regex engine (no WASM); the
// plain textarea still works if it fails to load (progressive enhancement).
import { createHighlighterCore } from 'shiki/core';
import { createJavaScriptRegexEngine } from 'shiki/engine/javascript';
import githubLight from '@shikijs/themes/github-light';
import githubDark from '@shikijs/themes/github-dark';
import { dotLang } from '../dot-grammar.ts';
import { DOT_LANGUAGE } from '../sample-fence.ts';

export { agseterrf, renderSvg } from '@knowvah/dot-engine';

/** Gives DOT text as HTML with colours. */
export type Highlight = (text: string) => string;

export async function createDotHighlighter(): Promise<Highlight> {
  const highlighter = await createHighlighterCore({
    themes: [githubLight, githubDark],
    langs: [dotLang],
    // Pure-JS regex engine: the DOT grammar is simple enough that the
    // JavaScript engine covers it fully, and it keeps the site's
    // no-WASM promise (the Oniguruma engine ships a .wasm binary).
    engine: createJavaScriptRegexEngine(),
  });
  return (text) =>
    highlighter.codeToHtml(text, {
      lang: DOT_LANGUAGE,
      themes: { light: 'github-light', dark: 'github-dark' },
      defaultColor: false,
    });
}
