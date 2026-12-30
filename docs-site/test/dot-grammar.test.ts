/** The colours of DOT text, in code blocks and in the editor of a live sample. */
import githubLight from '@shikijs/themes/github-light';
import { createHighlighterCore } from 'shiki/core';
import { createJavaScriptRegexEngine } from 'shiki/engine/javascript';
import { describe, expect, it } from 'vitest';
import { dotLang } from '../.vitepress/dot-grammar.ts';

const highlighter = await createHighlighterCore({
  themes: [githubLight],
  langs: [dotLang],
  engine: createJavaScriptRegexEngine(),
});

/** The colour of the piece of text that contains `word`. */
function colourOf(word: string, lang: string): string | undefined {
  const lines = highlighter.codeToTokensBase('digraph { // a remark\n  "a text" -> b }', { lang, theme: 'github-light' });
  return lines.flat().find(({ content }) => content.includes(word))?.color;
}

describe('the grammar', () => {
  it.each(['dot', 'graphviz', 'gv'])('gives a keyword, a text and a remark their own colours in %s', (lang) => {
    const colours = ['digraph', 'a text', 'a remark'].map((word) => colourOf(word, lang));
    expect(colours).not.toContain(undefined);
    expect(new Set(colours).size).toBe(3);
  });
});
