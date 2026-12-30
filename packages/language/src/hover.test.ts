import { describe, expect, it } from 'vitest';
import { CARET, cases } from '../test/helpers/fixtures.js';
import { docsUrl, hoverAt, type Hover, type HoverFacts } from './hover.js';
import { buildModel } from './model.js';
import { attribute, table } from './table.js';

function at(source: string): Hover | null {
  const offset = source.indexOf(CARET);
  expect(offset).toBeGreaterThanOrEqual(0);
  return hoverAt(buildModel(source.replace(CARET, '')), offset);
}

/** The hover at the `<caret>` as `name start-end`, or null. */
function found(source: string): string | null {
  const hover = at(source);
  return hover === null ? null : `${hover.facts.name} ${hover.start}-${hover.end}`;
}

/** `[source, the attribute and the range of its name, or null]` */
const HOVER_CASES: [source: string, expected: string | null][] = [
  ['digraph { rank<caret>dir=LR }', 'rankdir 10-17'],
  ['digraph { <caret>rankdir=LR }', 'rankdir 10-17'],
  ['digraph { rankdir<caret>=LR }', 'rankdir 10-17'],
  ['digraph { rankdir <caret>= LR }', null],
  ['digraph { rankdir=<caret>LR }', null],
  ['digraph { rankdir=L<caret>R }', null],
  ['digraph { a [sha<caret>pe=box] }', 'shape 13-18'],
  ['digraph { a ["sha<caret>pe"=box] }', 'shape 13-20'],
  ['digraph { a -> b [color=red, arrow<caret>head=dot] }', 'arrowhead 29-38'],
  ['digraph { node [font<caret>name=Arial] }', 'fontname 16-24'],
  ['digraph { subgraph cluster_a { la<caret>bel=x } }', 'label 31-36'],
  ['digraph { a [rank<caret>dir=LR] }', 'rankdir 13-20'],
  ['digraph { a [sha<caret>pe] }', 'shape 13-18'],
  ['digraph { a [sha<caret>pe=] }', 'shape 13-18'],
  ['digraph { a [color=red\n b [sha<caret>pe=box] }', 'shape 27-32'],
  ['digraph { a [col<caret>our=red] }', null],
  ['digraph { a [Sha<caret>pe=box] }', null],
  ['digraph { a<caret> [shape=box] }', null],
  ['digraph { sha<caret>pe -> b }', null],
  ['digraph { no<caret>de [shape=box] }', null],
  ['digraph { a [shape=sha<caret>pe] }', null],
  ['digraph { a // sha<caret>pe=box\n}', null],
  ['digraph { } rank<caret>dir=LR', null],
  ['<caret>', null],
];

describe('hoverAt', () => {
  it.each(HOVER_CASES)('at %j: %j', (source, expected) => {
    expect(found(source)).toBe(expected);
  });

  it('gives the facts of rankdir as the table has them', () => {
    const hover = at('digraph { rank<caret>dir=LR }');
    expect(hover?.facts).toEqual({
      name: 'rankdir',
      appliesTo: ['graph'],
      values: ['TB', 'LR', 'BT', 'RL'],
      type: 'rankdir',
      default: 'TB',
      engines: ['dot'],
      status: 'works',
      note: null,
      url: 'https://dot-engine.knowvah.com/docs/direction#rankdir',
    });
    expect(hover?.facts.url.endsWith('/docs/direction#rankdir')).toBe(true);
  });

  it('gives every attribute its nine facts, each equal to the table\'s', () => {
    for (const info of table.attributes) {
      const facts = at(`digraph { "${info.name}<caret>"=x }`)?.facts as HoverFacts;
      expect(Object.keys(facts)).toEqual(['name', 'appliesTo', 'values', 'type', 'default', 'engines', 'status', 'note', 'url']);
      expect(attribute(info.name)).toMatchObject(facts);
    }
  });

  it('answers null for an offset outside the text', () => {
    const model = buildModel('digraph { rankdir=LR }');
    expect(hoverAt(model, -1)).toBeNull();
    expect(hoverAt(model, 99)).toBeNull();
  });
});

describe('the shared cases', () => {
  const shared = cases<HoverFacts | null>('hover');

  it('are at least 5, each with a cursor, some with facts and some without', () => {
    expect(shared.length).toBeGreaterThanOrEqual(5);
    expect(shared.filter(({ caret }) => caret === null)).toEqual([]);
    expect(shared.some(({ expected }) => expected === null)).toBe(true);
    expect(shared.filter(({ expected }) => expected !== null).length).toBeGreaterThanOrEqual(3);
  });

  it.each(shared)('$name', ({ text, caret, expected }) => {
    expect(hoverAt(buildModel(text), caret as number)?.facts ?? null).toEqual(expected);
  });
});

const URL = 'https://dot-engine.knowvah.com/docs/direction#rankdir';
const SPANISH = 'https://dot-engine.knowvah.com/es/docs/direction#rankdir';

/** `[language, locales, the link]`: the cases the contracts list, which the Kotlin tests repeat. */
const DOCS_CASES: [language: string, locales: string[], expected: string][] = [
  ['es', ['es'], SPANISH],
  ['es-MX', ['es'], SPANISH],
  ['es_MX', ['es'], SPANISH],
  ['ES', ['es'], SPANISH],
  ['es-419', ['de', 'es', 'fr'], SPANISH],
  ['pt-BR', ['pt-br'], 'https://dot-engine.knowvah.com/pt-br/docs/direction#rankdir'],
  ['pt_BR', ['pt-br'], 'https://dot-engine.knowvah.com/pt-br/docs/direction#rankdir'],
  ['pt-br', ['pt-BR'], 'https://dot-engine.knowvah.com/pt-BR/docs/direction#rankdir'],
  ['pt-BR', ['pt', 'pt-br'], 'https://dot-engine.knowvah.com/pt-br/docs/direction#rankdir'],
  ['pt-PT', ['pt', 'pt-br'], 'https://dot-engine.knowvah.com/pt/docs/direction#rankdir'],
  ['pt', ['pt-br'], URL],
  ['de', ['es'], URL],
  ['en', ['es'], URL],
  ['en-US', ['es', 'pt-br'], URL],
  ['es', [], URL],
  ['', ['es'], URL],
];

describe('docsUrl', () => {
  it.each(DOCS_CASES)('for %j with %j is %s', (language, locales, expected) => {
    expect(docsUrl(URL, language, locales)).toBe(expected);
  });

  it('uses the locales of the table when none are given', () => {
    const [first] = table.docsLocales;
    expect(docsUrl(URL, 'en')).toBe(URL);
    expect(docsUrl(URL, first ?? 'es')).toBe(first === undefined ? URL : URL.replace('/docs/', `/${first}/docs/`));
  });

  it('leaves a link without "/docs/" as it is, and changes only the first "/docs/"', () => {
    expect(docsUrl('https://example.com/attrs#rankdir', 'es', ['es'])).toBe('https://example.com/attrs#rankdir');
    expect(docsUrl('https://example.com/docs/a/docs/b', 'es', ['es'])).toBe('https://example.com/es/docs/a/docs/b');
  });
});
