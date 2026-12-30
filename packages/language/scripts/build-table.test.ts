import { describe, expect, it } from 'vitest';
import { buildTable, COMPASS, DOCS_BASE_URL, NOT_ARROW_VALUES, tableText } from './build-table.mjs';

const SOURCE = { engineRepo: 'knowvah/dot-engine', engineCommit: 'abc123', graphvizTag: '1.2.3' };
const X11_TEXT = '# name r g b a\nred 255 0 0 255\n\ntransparent 255 255 254 0\n';
const SVG_TEXT = 'red 255 0 0 255\n';
/** The English pages of the two topics the small catalogue links to. */
const ENGLISH_PAGES = ['docs-site/docs/direction.md', 'docs-site/docs/fdp.md', 'docs-site/index.md'];

type Entry = Record<string, unknown>;

/** A catalogue entry with every field the generator reads; `fields` overrides. */
function entry(kind: string, name: string, fields: Entry = {}): Entry {
  return {
    id: `${kind}:${name}`,
    kind,
    name,
    appliesTo: ['graph'],
    engines: 'all',
    type: null,
    default: null,
    minimum: null,
    values: null,
    status: 'works',
    statusNote: null,
    topic: 'attributes',
    evidence: { c: 'lib/x.c:1', port: null, render: null },
    assets: [],
    noVisibleEffect: null,
    ...fields,
  };
}

/** A small catalogue: two attributes, one type with values, the two colour lists. `changes` replaces kinds. */
function catalogue(changes: Record<string, Entry[]> = {}): Record<string, Entry[]> {
  return {
    attribute: [
      entry('attribute', 'rankdir', { engines: ['dot'], type: 'type:rankdir', default: 'TB', topic: 'direction' }),
      entry('attribute', 'K', { appliesTo: ['graph', 'cluster'], type: 'double', minimum: '0', topic: 'fdp' }),
    ],
    type: [entry('type', 'rankdir', { appliesTo: [], values: ['TB', 'LR'], topic: 'direction' })],
    shape: [entry('shape', 'ellipse'), entry('shape', 'box')],
    arrow: [entry('arrow', 'vee'), entry('arrow', 'o'), entry('arrow', 'multiple'), entry('arrow', 'box')],
    style: [entry('style', 'solid'), entry('style', 'dashed')],
    color: [
      entry('color', 'x11', { values: ['red', 'transparent'] }),
      entry('color', 'svg', { values: ['red'] }),
      entry('color', 'blues', { values: ['blues3'] }),
    ],
    engine: [entry('engine', 'neato'), entry('engine', 'dot')],
    ...changes,
  };
}

function build(changes: Record<string, Entry[]> = {}, x11Text = X11_TEXT, svgText = SVG_TEXT) {
  return buildTable({ catalogue: catalogue(changes), x11Text, svgText, source: SOURCE, sitePaths: ENGLISH_PAGES });
}

/** The locales the table lists when the site has `pages` besides the English ones. */
function localesWith(...pages: string[]): string[] {
  const sitePaths = [...ENGLISH_PAGES, ...pages];
  return buildTable({ catalogue: catalogue(), x11Text: X11_TEXT, svgText: SVG_TEXT, source: SOURCE, sitePaths })
    .docsLocales;
}

/** The table the small catalogue gives: the shape `contracts.md` states. */
const SMALL_TABLE = {
  license: 'EPL-2.0',
  source: SOURCE,
  docsLocales: [],
  attributes: [
    {
      name: 'K',
      appliesTo: ['graph', 'cluster'],
      engines: 'all',
      type: 'double',
      values: null,
      default: null,
      minimum: '0',
      status: 'works',
      note: null,
      url: `${DOCS_BASE_URL}fdp#k`,
    },
    {
      name: 'rankdir',
      appliesTo: ['graph'],
      engines: ['dot'],
      type: 'rankdir',
      values: ['TB', 'LR'],
      default: 'TB',
      minimum: null,
      status: 'works',
      note: null,
      url: `${DOCS_BASE_URL}direction#rankdir`,
    },
  ],
  shapes: ['box', 'ellipse'],
  arrows: ['box', 'vee'],
  styles: ['dashed', 'solid'],
  engines: ['dot', 'neato'],
  compass: ['n', 'ne', 'e', 'se', 's', 'sw', 'w', 'nw', 'c', '_'],
  colors: {
    x11: { red: [255, 0, 0, 255], transparent: [255, 255, 254, 0] },
    svg: { red: [255, 0, 0, 255] },
  },
};

describe('buildTable', () => {
  it('writes the contract\'s shape', () => {
    expect(build()).toEqual(SMALL_TABLE);
  });

  it('builds each link from the topic and the anchor of the name', () => {
    const attribute = [entry('attribute', 'Label.Font Size', { topic: 'labels' })];

    expect(build({ attribute }).attributes[0]?.url).toBe('https://dot-engine.knowvah.com/docs/labels#label-font-size');
  });

  it('prefers the attribute\'s own values to its type\'s', () => {
    const attribute = [entry('attribute', 'rankdir', { type: 'type:rankdir', values: ['RL'] })];

    expect(build({ attribute }).attributes[0]?.values).toEqual(['RL']);
  });

  it('writes true and false for every attribute of type bool', () => {
    const attribute = [entry('attribute', 'center', { type: 'type:bool' })];
    const type = [entry('type', 'bool', { appliesTo: [], values: ['true', 'false', 'yes'] })];

    expect(build({ attribute, type }).attributes[0]).toMatchObject({ type: 'bool', values: ['true', 'false'] });
  });

  it('keeps the status and its note, and leaves out the evidence, the assets and noVisibleEffect', () => {
    const attribute = [
      entry('attribute', 'center', { status: 'ignored', statusNote: 'Pages only.', noVisibleEffect: 'Pages.' }),
    ];

    const [built] = build({ attribute }).attributes;

    expect(built).toMatchObject({ status: 'ignored', note: 'Pages only.' });
    expect(Object.keys(built ?? {})).toEqual([
      'name', 'appliesTo', 'engines', 'type', 'values', 'default', 'minimum', 'status', 'note', 'url',
    ]);
  });

  it('leaves the modifiers and "multiple" out of the arrow names', () => {
    const arrow = [...NOT_ARROW_VALUES, 'normal'].map((name) => entry('arrow', name));

    expect(build({ arrow }).arrows).toEqual(['normal']);
  });

  it('reads a name written with its scheme, as Graphviz\'s SVG file has it', () => {
    expect(build({}, X11_TEXT, '/svg/red 255 0 0 255\n').colors.svg).toEqual({ red: [255, 0, 0, 255] });
  });

  it('does not share the compass list between two tables', () => {
    expect(build().compass).toEqual([...COMPASS]);
    expect(build().compass).not.toBe(build().compass);
  });
});

describe('buildTable lists the languages of the docs', () => {
  it('names a locale that has a page for every topic the table links to', () => {
    expect(localesWith('docs-site/es/docs/direction.md', 'docs-site/es/docs/fdp.md')).toEqual(['es']);
  });

  it('leaves out a locale that lacks the page of one topic', () => {
    expect(localesWith('docs-site/es/docs/direction.md')).toEqual([]);
  });

  it('sorts the locales, and reads a prefix with a region', () => {
    const pages = ['pt-br', 'de'].flatMap((locale) =>
      ['direction', 'fdp', 'extra'].map((topic) => `docs-site/${locale}/docs/${topic}.md`),
    );

    expect(localesWith(...pages)).toEqual(['de', 'pt-br']);
  });

  it('does not take other translated pages for the docs', () => {
    const pages = ['docs-site/es/guide/direction.md', 'docs-site/es/guide/fdp.md', 'docs-site/es/index.md'];

    expect(localesWith(...pages)).toEqual([]);
  });
});

describe('buildTable refuses', () => {
  const without = (field: string): Entry[] => {
    const broken = entry('attribute', 'rankdir');
    delete broken[field];
    return [broken];
  };

  it.each(['appliesTo', 'engines', 'type', 'default', 'minimum', 'values', 'status', 'statusNote', 'topic'])(
    'an attribute without %s, naming the entry',
    (field) => {
      expect(() => build({ attribute: without(field) })).toThrow(`attribute:rankdir: ${field} is missing`);
    },
  );

  it.each([
    ['an unknown status', { status: 'broken' }, 'attribute:rankdir: status "broken" is not one of works, partial'],
    ['an unknown place', { appliesTo: ['graph', 'page'] }, 'attribute:rankdir: appliesTo has "page"'],
    ['no place at all', { appliesTo: [] }, 'attribute:rankdir: appliesTo is empty'],
    ['no topic', { topic: null }, 'attribute:rankdir: topic is null, so it has no link'],
    ['an unknown type', { type: 'type:nope' }, 'attribute:rankdir: type "type:nope" is not in the catalogue'],
    ['engines that are not a list', { engines: 'dot' }, 'attribute:rankdir: engines is neither "all" nor a list'],
    ['values that are not a list', { values: 'TB' }, 'attribute:rankdir: values is neither null nor a list'],
  ])('%s', (_title, fields, message) => {
    expect(() => build({ attribute: [entry('attribute', 'rankdir', fields)] })).toThrow(message);
  });

  it('a catalogue without one of its kinds', () => {
    const { shape: _shape, ...rest } = catalogue();

    const input = { catalogue: rest, x11Text: X11_TEXT, svgText: SVG_TEXT, source: SOURCE, sitePaths: ENGLISH_PAGES };

    expect(() => buildTable(input)).toThrow('The catalogue has no "shape" entries');
  });

  it('a colour file that lacks a name of the catalogue\'s list, naming it', () => {
    expect(() => build({}, 'red 255 0 0 255\n')).toThrow(
      'x11: the catalogue has names the colour file lacks: transparent',
    );
  });

  it('a colour file with a name the catalogue\'s list lacks, naming it', () => {
    expect(() => build({}, X11_TEXT, `${SVG_TEXT}teal 0 128 128 255\n`)).toThrow(
      'svg: the colour file has names the catalogue lacks: teal',
    );
  });

  it('a catalogue without the list of a colour file', () => {
    const color = [entry('color', 'x11', { values: ['red', 'transparent'] })];

    expect(() => build({ color })).toThrow('color:svg: the catalogue has no such entry with values');
  });

  it.each([
    ['too few numbers', 'red 255 0 0\n', 'x11 line 1: expected "name r g b a", found "red 255 0 0"'],
    ['a number out of range', 'red 256 0 0 255\n', 'x11 line 1: expected "name r g b a", found "red 256 0 0 255"'],
    ['a name twice', 'red 255 0 0 255\n# again\nred 1 1 1 255\n', 'x11 line 3: "red" is listed twice'],
  ])('a colour line with %s', (_title, x11Text, message) => {
    expect(() => build({}, x11Text)).toThrow(message);
  });
});

describe('tableText', () => {
  it('gives the same bytes for the same inputs', () => {
    expect(tableText(build())).toBe(tableText(build()));
  });

  it('does not depend on the order of the catalogue\'s entries', () => {
    const reversed = Object.fromEntries(Object.entries(catalogue()).map(([kind, list]) => [kind, [...list].reverse()]));
    const sitePaths = [...ENGLISH_PAGES].reverse();
    const again = buildTable({ catalogue: reversed, x11Text: X11_TEXT, svgText: SVG_TEXT, source: SOURCE, sitePaths });

    expect(tableText(again)).toBe(tableText(build()));
  });

  it('is JSON that reads back as the table, and ends with a newline', () => {
    const text = tableText(build());

    expect(JSON.parse(text)).toEqual(build());
    expect(text.endsWith('}\n')).toBe(true);
  });

  it('writes one attribute and one colour per line', () => {
    const lines = tableText(build()).split('\n');

    expect(lines.filter((line) => line.startsWith('    {"name":'))).toHaveLength(2);
    expect(lines).toContain('      "transparent": [255, 255, 254, 0]');
  });
});
