import { describe, expect, it } from 'vitest';
import { CARET, cases } from '../test/helpers/fixtures.js';
import { completionsAt, COMPLETION_KINDS, type Completion } from './completion.js';
import { attribute, table } from './table.js';

/** The completions at the `<caret>` of `source`. */
function at(source: string): Completion[] {
  const offset = source.indexOf(CARET);
  expect(offset).toBeGreaterThanOrEqual(0);
  return completionsAt(source.replace(CARET, ''), offset);
}

const labels = (source: string, kind?: string): string[] =>
  at(source)
    .filter((completion) => kind === undefined || completion.kind === kind)
    .map(({ label }) => label);

const kinds = (source: string): string[] => [...new Set(at(source).map(({ kind }) => kind))];

const STATEMENT_KEYWORDS = ['node', 'edge', 'graph', 'subgraph'];
const COMPASS = ['n', 'ne', 'e', 'se', 's', 'sw', 'w', 'nw', 'c', '_'];

/** `[source, the kinds offered]`: what kind of thing fits where. An empty list is nothing at all. */
const KIND_CASES: [source: string, expected: string[]][] = [
  ['<caret>', ['keyword']],
  ['  <caret>digraph { }', ['keyword']],
  ['strict <caret>', ['keyword']],
  ['strict graph <caret>', []],
  ['digraph G <caret>', []],
  ['digraph { } <caret>', []],
  ['digraph { a } junk { <caret>', []],
  ['foo <caret>', []],
  ['digraph { <caret> }', ['keyword', 'attribute']],
  ['digraph { a; <caret> }', ['keyword', 'attribute', 'node']],
  ['digraph { a <caret> }', ['keyword', 'attribute', 'node']],
  ['digraph { a -> b <caret> }', ['keyword', 'attribute', 'node']],
  ['digraph { a [shape=box] <caret> }', ['keyword', 'attribute', 'node']],
  ['digraph { a { b } <caret> }', ['keyword', 'attribute', 'node']],
  ['digraph { rankdir=LR <caret> }', ['keyword', 'attribute']],
  ['digraph { a, <caret> }', ['keyword', 'attribute', 'node']],
  ['digraph { a -> <caret> }', ['node']],
  ['graph { a -- <caret> }', ['node']],
  ['digraph { a:<caret> }', ['compass']],
  ['digraph { a:p:<caret> }', ['compass']],
  ['digraph { rankdir=<caret> }', ['value']],
  ['digraph { rankdir = L<caret> }', ['value']],
  ['digraph { a [<caret>] }', ['attribute']],
  ['digraph { a [shape=box; <caret>] }', ['attribute']],
  ['digraph { a [shape="box" <caret>] }', ['attribute']],
  ['digraph { a [shape=<caret>] }', ['value']],
  ['digraph { a [shape <caret>] }', []],
  ['digraph { a [shape=box] [<caret>] }', ['attribute']],
  ['digraph { a [label=<caret>] }', []],
  ['digraph { a [shape=box\n } <caret>', []],
  ['digraph { subgraph s { a [shape=box\n } <caret>', ['keyword', 'attribute', 'node']],
  ['digraph { a [nosuch=<caret>] }', []],
  ['digraph { a [=<caret>] }', []],
  ['digraph { =<caret> }', []],
  ['digraph { node <caret> }', []],
  ['digraph { edge <caret> }', []],
  ['digraph { graph <caret> }', []],
  ['digraph { subgraph <caret> }', []],
  ['digraph { subgraph s <caret> }', []],
  ['digraph { subgraph s { <caret> } }', ['keyword', 'attribute']],
  ['digraph { "a" + <caret> }', []],
  ['digraph { a -<caret>> b }', []],
  ['digraph { a // b <caret>\n}', []],
  ['digraph { a // b\n<caret>}', ['keyword', 'attribute', 'node']],
  ['digraph { # b<caret>\n}', []],
  ['digraph { /* b <caret>*/ }', []],
  ['digraph { /* b */<caret> }', ['keyword', 'attribute']],
  ['digraph { /* b <caret>', []],
  ['digraph { a [label=<b<caret>>] }', []],
  ['digraph { a [label=<b><caret>] }', ['attribute']],
  ['digraph { a [label=<b<caret>', []],
  ['digraph { "a<caret>" }', []],
  ['digraph { "a"<caret> }', ['keyword', 'attribute']],
  ['digraph { a -> "b<caret>', []],
  ['digraph { a [color="<caret>"] }', ['value']],
  ['digraph { a [color="re<caret>', ['value']],
  ['digraph { a [label="<caret>"] }', []],
];

/** `[source, an attribute that is offered, one that is not]` */
const ATTRIBUTE_CASES: [source: string, offered: string, notOffered: string][] = [
  ['digraph { a [<caret>] }', 'shape', 'arrowhead'],
  ['digraph { a -> b c [<caret>] }', 'shape', 'arrowhead'],
  ['digraph { a -> b; c [<caret>] }', 'shape', 'arrowhead'],
  ['digraph { a -> b [color=red] c [<caret>] }', 'shape', 'arrowhead'],
  ['digraph { a -> b { c } [<caret>] }', 'shape', 'arrowhead'],
  ['digraph { node [<caret>] }', 'shape', 'arrowhead'],
  ['digraph { a -> b [<caret>] }', 'arrowhead', 'shape'],
  ['digraph { a -> b [color=red] [<caret>] }', 'arrowhead', 'shape'],
  ['digraph { a -> b:n [<caret>] }', 'arrowhead', 'shape'],
  ['digraph { a -> { b c } [<caret>] }', 'arrowhead', 'shape'],
  ['digraph { a -> subgraph s { b } [<caret>] }', 'arrowhead', 'shape'],
  ['digraph { a -> subgraph { b } [<caret>] }', 'arrowhead', 'shape'],
  ['digraph { a -> "b" + "c" [<caret>] }', 'arrowhead', 'shape'],
  ['digraph { edge [<caret>] }', 'arrowhead', 'shape'],
  ['digraph { a -> b; edge [x=y, <caret>] }', 'arrowhead', 'shape'],
  ['digraph { graph [<caret>] }', 'rankdir', 'shape'],
  ['digraph { <caret> }', 'rankdir', 'shape'],
  ['digraph { a [shape=box\n <caret> }', 'shape', 'rankdir'],
  ['digraph { a [shape=box\n node [<caret>', 'shape', 'rankdir'],
  ['digraph { a [shape=box\n b -> c [<caret>', 'arrowhead', 'rankdir'],
  ['digraph { subgraph cluster_a { <caret> } }', 'pencolor', 'rankdir'],
  ['digraph { subgraph "Cluster A" { graph [<caret>] } }', 'pencolor', 'rankdir'],
  ['digraph { subgraph cluster_a { a } <caret> }', 'rankdir', 'pencolor'],
  ['digraph { subgraph s { <caret> } }', 'rankdir', 'shape'],
  ['digraph { subgraph s { <caret> } }', 'pencolor', 'arrowhead'],
  ['digraph { subgraph s { <caret> } }', 'rank', 'arrowhead'],
  ['digraph { { graph [<caret>] } }', 'rank', 'shape'],
  ['digraph { subgraph cluster_a { { <caret> } } }', 'rankdir', 'shape'],
  ['digraph { subgraph cluster_a { node [<caret>] } }', 'shape', 'pencolor'],
  ['digraph { cluster_a { <caret> } }', 'rankdir', 'shape'],
];

/** `[the attribute, its values]` */
const VALUE_CASES: [name: string, expected: readonly string[]][] = [
  ['rankdir', ['TB', 'LR', 'BT', 'RL']],
  ['center', ['true', 'false']],
  ['dir', ['forward', 'back', 'both', 'none']],
  ['arrowhead', table.arrows],
  ['arrowtail', table.arrows],
  ['style', table.styles],
  ['layout', table.engines],
  ['color', Object.keys(table.colors.x11)],
  ['fontcolor', Object.keys(table.colors.x11)],
  ['"shape"', table.shapes],
  ['label', []],
  ['Shape', []],
];

describe('completionsAt', () => {
  it.each(KIND_CASES)('at %j offers %j', (source, expected) => {
    expect(kinds(source)).toEqual(expected);
  });

  it('has the five kinds', () => {
    expect(COMPLETION_KINDS).toEqual(['keyword', 'attribute', 'value', 'node', 'compass']);
  });
});

describe('the shared cases', () => {
  const shared = cases<{ labels: string[] }>('completion');

  it('are at least 12, each with a cursor', () => {
    expect(shared.length).toBeGreaterThanOrEqual(12);
    expect(shared.filter(({ caret }) => caret === null)).toEqual([]);
  });

  it.each(shared)('$name', ({ text, caret, expected }) => {
    const found = completionsAt(text, caret as number).map(({ label }) => label);
    expect(new Set(found).size).toBe(found.length);
    expect([...found].sort()).toEqual([...expected.labels].sort());
  });
});

describe('keywords', () => {
  it('offers the three that can start a file, and after "strict" the two kinds of graph', () => {
    expect(labels('<caret>')).toEqual(['strict', 'graph', 'digraph']);
    expect(labels('// a comment\n<caret>')).toEqual(['strict', 'graph', 'digraph']);
    expect(labels('dig<caret>')).toEqual(['strict', 'graph', 'digraph']);
    expect(labels('strict <caret>')).toEqual(['graph', 'digraph']);
    expect(labels('STRICT di<caret>')).toEqual(['graph', 'digraph']);
  });

  it('offers the four that can start a statement', () => {
    expect(labels('digraph { <caret> }', 'keyword')).toEqual(STATEMENT_KEYWORDS);
    expect(labels('digraph { subgraph s { a; no<caret> } }', 'keyword')).toEqual(STATEMENT_KEYWORDS);
  });
});

describe('attributes', () => {
  const appliesTo = (label: string): readonly string[] => attribute(label)?.appliesTo ?? [];

  it('offers in an edge\'s list every attribute of edges and no other', () => {
    const found = labels('digraph { a -> b [<caret>] }');
    expect(found.length).toBeGreaterThan(40);
    expect(found.filter((label) => !appliesTo(label).includes('edge'))).toEqual([]);
    expect(found).toContain('arrowhead');
    expect(found).not.toContain('rankdir');
    expect(found).toHaveLength(table.attributes.filter((info) => info.appliesTo.includes('edge')).length);
  });

  it.each(ATTRIBUTE_CASES)('at %j offers %j and not %j', (source, offered, notOffered) => {
    const found = labels(source, 'attribute');
    expect(found).toContain(offered);
    expect(found).not.toContain(notOffered);
  });
});

describe('values', () => {
  it('offers the 63 shapes for "shape"', () => {
    const found = at('digraph { a [shape=<caret>] }');
    expect(found).toHaveLength(63);
    expect(found.map(({ label }) => label)).toEqual(table.shapes);
    expect(kinds('digraph { a [shape=<caret>] }')).toEqual(['value']);
  });

  it.each(VALUE_CASES)('of %s', (name, expected) => {
    expect(labels(`digraph { a [${name}=<caret>] }`)).toEqual(expected);
    expect(labels(`digraph { ${name} = x<caret> }`)).toEqual(expected);
  });

  it('offers them inside the quotes of a value, closed or not', () => {
    expect(labels('digraph { a [shape="<caret>"] }')).toEqual(table.shapes);
    expect(labels('digraph { a [shape="bo<caret>x"] }')).toEqual(table.shapes);
    expect(labels('digraph { a [shape="bo<caret>')).toEqual(table.shapes);
    expect(labels('digraph { a [style="dashed,<caret>"] }')).toEqual(table.styles);
  });
});

describe('nodes', () => {
  it('offers every node of the text after an edge operator', () => {
    expect(at('digraph { alpha; beta; alpha -> <caret> }')).toEqual([
      { label: 'alpha', kind: 'node' },
      { label: 'beta', kind: 'node' },
    ]);
  });

  it('leaves out the name being typed, unless it is written elsewhere too', () => {
    expect(labels('digraph { alpha; beta; alpha -> be<caret> }')).toEqual(['alpha', 'beta']);
    expect(labels('digraph { alpha; beta; alpha -> ga<caret> }')).toEqual(['alpha', 'beta']);
    expect(labels('digraph { alpha -> <caret>gamma }')).toEqual(['alpha', 'gamma']);
    expect(labels('digraph { alpha -> gam<caret>ma }')).toEqual(['alpha']);
  });

  it('writes a name as it must be typed', () => {
    const source = 'digraph { "two words" -> <<b>x</b>> -> "node" -> 42 -> "a\\"b" -> "plain" -> <caret> }';
    expect(labels(source)).toEqual(['"two words"', '<<b>x</b>>', '"node"', '42', '"a\\"b"', 'plain']);
  });

  it('finds them in a broken text and in subgraphs', () => {
    expect(labels('digraph { a [color=red\n subgraph s { b -> c } d -> <caret>', 'node')).toEqual(['a', 'b', 'c', 'd']);
  });
});

describe('compass points', () => {
  it('offers the ten after a colon', () => {
    expect(at('digraph { a:<caret> }')).toEqual(COMPASS.map((label) => ({ label, kind: 'compass' })));
    expect(labels('digraph { a -> b:port:s<caret> }')).toEqual(COMPASS);
  });
});

describe('nothing', () => {
  it.each([
    'digraph { a -> b // to <caret>\n}',
    'digraph { a -> b // to<caret>',
    'digraph { a [label=<<b><caret>x</b>>] }',
    'digraph { /* <caret> */ }',
    '# <caret>',
  ])('at %j', (source) => {
    expect(at(source)).toEqual([]);
  });

  it('for an offset outside the text', () => {
    expect(completionsAt('digraph { a -> }', 99).map(({ kind }) => kind)).toEqual([]);
    expect(completionsAt('digraph { a -> ', 99)).toEqual([{ label: 'a', kind: 'node' }]);
  });
});
