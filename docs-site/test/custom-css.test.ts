// @vitest-environment jsdom
/** The corrections of the drawings in custom.css, on what dot-engine writes. */
import { EstimateTextMeasurer, renderSvg, setTextMeasurer } from '@knowvah/dot-engine';
import { describe, expect, it } from 'vitest';
import { readRepo } from './helpers/files.ts';

// jsdom has no canvas to measure text with.
setTextMeasurer(new EstimateTextMeasurer());

const css = readRepo('docs-site/.vitepress/theme/custom.css');
/** The selector of the rule that takes the background away. */
const background = /^(\.dot-diagram .*polygon.*) \{\n {2}fill: none;/m.exec(css)![1]!;

describe('the background of a drawing', () => {
  it.each(['digraph { a [shape=box, style=filled, fillcolor=white] }', 'digraph G { a [shape=box, style=filled, fillcolor=white] }'])(
    'is the one shape without a colour in %s',
    (graph) => {
      document.body.innerHTML = `<div class="dot-diagram">${renderSvg(graph, 'dot')}</div>`;
      const found = [...document.querySelectorAll(background)];
      expect(found.map((element) => element.parentElement!.getAttribute('class'))).toEqual(['graph']);
      expect(document.querySelectorAll('.node polygon').length).toBe(1);
    },
  );
});
