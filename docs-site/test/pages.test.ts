/** The English pages: their graphs, the words in them, and what links to them. */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { agseterrf, renderSvg } from '@knowvah/dot-engine';
import { parseFenceInfo } from '@knowvah/vitepress-plugin-dot';
import { describe, expect, it } from 'vitest';
import { EN, LOCALES, navFor, sidebarFor } from '../.vitepress/i18n.ts';
import { englishPages, englishUrl, PAGES_ROOT } from '../.vitepress/pages.ts';
import { isLiveSample } from '../.vitepress/sample-fence.ts';
import { translateSample, unknownTexts } from '../.vitepress/sample-texts.ts';
import { KEPT, SAMPLE_TEXTS } from '../.vitepress/sample-words.ts';
import { drawWithMessages } from '../.vitepress/theme/draw-messages.ts';
import { internalLinks, parsePage } from './helpers/lint.ts';
import { XX_LOCALE } from './helpers/locale.ts';

const pages = englishPages(PAGES_ROOT);
const parsed = pages.map((page) => ({ page, ...parsePage(readFileSync(join(PAGES_ROOT, page), 'utf8')) }));

const graphs = parsed.flatMap(({ page, fences }) =>
  fences
    .map(({ info, body }) => ({ page, info, body, fence: parseFenceInfo(info) }))
    .filter(({ fence }) => fence.lang === 'dot' || fence.lang === 'graphviz'),
);
type Graph = (typeof graphs)[number];
const kindOf = ({ info, fence }: Graph): string => (isLiveSample(info) ? 'dot sample' : fence.lang);
const isDrawn = (graph: Graph): boolean => kindOf(graph) !== 'dot';

function expectDrawn(source: string, { fence }: Graph): void {
  const { svg, messages } = drawWithMessages({ renderSvg, agseterrf }, source, fence.engine ?? 'dot');
  expect(messages).toEqual([]);
  expect(svg).toContain('</svg>');
}

describe('the English pages', () => {
  it('are found', () => {
    expect(pages).toEqual(expect.arrayContaining(['index.md', 'examples.md']));
  });

  it('are where the navigation, the sidebar and the pages themselves link to', () => {
    // VitePress looks for dead links in the text only, not in its configuration and front matter.
    const urls = pages.map(englishUrl);
    const inMenus = [...navFor('', EN), ...sidebarFor('', EN)].map(({ link }) => link);
    const inPages = parsed.flatMap((page) => internalLinks(page)).map((link) => link.split(/[?#]/)[0]!);
    expect([...inMenus, ...inPages].filter((link) => !urls.includes(link))).toEqual([]);
  });
});

describe('the graphs on the pages', () => {
  it('are of all three kinds', () => {
    expect([...new Set(graphs.map(kindOf))].sort()).toEqual(['dot', 'dot sample', 'graphviz']);
  });

  it.each(graphs.filter(isDrawn))('are drawn without a message: $page, $info', (graph) => {
    expectDrawn(graph.body, graph);
  });

  // The language of the tests is there so that this looks at something before the first translation.
  it.each(Object.entries({ xx: XX_LOCALE, ...LOCALES }))('are drawn without a message in %s', (_prefix, { samples }) => {
    for (const graph of graphs.filter(isDrawn)) expectDrawn(translateSample(graph.body, samples), graph);
  });

  it.each(graphs)('show only words that the lists have: $page, $info', ({ body }) => {
    const known = new Set<string>([...SAMPLE_TEXTS, ...KEPT]);
    const isWord = (text: string): boolean => /\p{L}{2}/u.test(text);
    expect(unknownTexts(body, known).filter(isWord)).toEqual([]);
  });

  it('use every word in the list, so that nobody translates one for nothing', () => {
    const used = new Set(graphs.flatMap(({ body }) => unknownTexts(body, new Set())));
    expect(SAMPLE_TEXTS.filter((text) => !used.has(text))).toEqual([]);
  });
});
