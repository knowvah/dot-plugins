import { describe, expect, it } from 'vitest';
import { buildModel, type AttributeSite, type DotModel, type NodeOccurrence } from './model.js';

/** A site as `place name=value@valueStart`, or `place name` when it has no value. */
function siteLine(text: string, site: AttributeSite): string {
  expect(text.slice(site.nameStart, site.nameEnd)).not.toBe('');
  const value = site.valueStart === null ? '' : `=${String(site.value)}@${site.valueStart}`;
  return `${site.place} ${site.name}${value}`;
}

const sites = (text: string): string[] => buildModel(text).sites.map((site) => siteLine(text, site));

/** The node occurrences as `name@start`, with the text of each range checked against `written`. */
function nodes(text: string): string[] {
  return buildModel(text).nodes.map(({ name, start }) => `${name}@${start}`);
}

const written = (model: DotModel, occurrence: NodeOccurrence): string =>
  model.text.slice(occurrence.start, occurrence.end);

/** `[text, kind, strict]` */
const KIND_CASES: [text: string, kind: string | null, strict: boolean][] = [
  ['digraph { }', 'digraph', false],
  ['graph { }', 'graph', false],
  ['strict digraph G { }', 'digraph', true],
  ['STRICT Graph { }', 'graph', true],
  ['DiGraph', 'digraph', false],
  ['strict { }', null, true],
  ['', null, false],
  ['// only a comment', null, false],
  ['{ a -> b }', null, false],
  ['foo graph { }', 'graph', false],
];

/** `[text, the places of its sites in order]` */
const PLACE_CASES: [text: string, places: string[]][] = [
  [
    'graph { subgraph cluster_x { color=red } subgraph s { rank=same } node [shape=box] a -- b [dir=both] }',
    ['cluster', 'subgraph', 'node', 'edge'],
  ],
  ['digraph { rankdir=LR; graph [bgcolor=white] }', ['graph', 'graph']],
  ['digraph { node [a=b]; edge [c=d]; e [f=g]; h -> i [j=k] }', ['node', 'edge', 'node', 'edge']],
  ['digraph { subgraph cluster_a { graph [a=b]; node [c=d]; edge [e=f]; g [h=i] } }', ['cluster', 'node', 'edge', 'node']],
  ['digraph { subgraph s { graph [a=b]; c=d } }', ['subgraph', 'subgraph']],
  ['digraph { { a=b } subgraph { c=d } }', ['subgraph', 'subgraph']],
  ['digraph { subgraph CLUSTER_A { a=b } subgraph Cluster { c=d } subgraph "cluster 1" { e=f } }', ['cluster', 'cluster', 'cluster']],
  ['digraph { subgraph a_cluster { a=b } subgraph clust { c=d } }', ['subgraph', 'subgraph']],
  ['digraph { subgraph cluster_a { subgraph s { a=b } c=d } e=f }', ['subgraph', 'cluster', 'graph']],
  ['digraph { subgraph s { subgraph cluster_a { a=b } c=d } }', ['cluster', 'subgraph']],
  ['digraph { a -> subgraph cluster_b { c=d } [e=f] }', ['cluster', 'edge']],
  ['digraph { subgraph s { cluster=true; a=b } }', ['cluster', 'cluster']],
  ['digraph { subgraph s { a=b; graph [cluster=YES] } }', ['cluster', 'cluster']],
  ['digraph { subgraph s { cluster=1 } subgraph t { cluster=0 } subgraph u { cluster=no } }', ['cluster', 'subgraph', 'subgraph']],
  ['digraph { subgraph s { cluster=true; cluster=false } subgraph t { cluster=maybe } }', ['subgraph', 'subgraph', 'subgraph']],
  ['digraph { subgraph cluster_a { cluster=false } }', ['cluster']],
  ['digraph { subgraph s { subgraph t { cluster=true } a=b } node [cluster=true] }', ['cluster', 'subgraph', 'node']],
  ['digraph { cluster=true; a=b }', ['graph', 'graph']],
  ['digraph { graph x = [a=b] node y = [c=d] }', ['graph', 'node']],
];

describe('the graph kind', () => {
  it.each(KIND_CASES)('of %j is %s, strict %s', (text, kind, strict) => {
    expect(buildModel(text)).toMatchObject({ kind, strict });
  });
});

describe('attribute sites', () => {
  it.each(PLACE_CASES)('of %j have the places %j', (text, places) => {
    expect(buildModel(text).sites.map(({ place }) => place)).toEqual(places);
  });

  it('give the name and the value as text, with the range of each', () => {
    const text = 'digraph { a [label="x y", "shape"=box] }';

    expect(buildModel(text).sites).toEqual([
      { name: 'label', nameStart: 13, nameEnd: 18, value: 'x y', valueStart: 19, valueEnd: 24, place: 'node' },
      { name: 'shape', nameStart: 26, nameEnd: 33, value: 'box', valueStart: 34, valueEnd: 37, place: 'node' },
    ]);
  });

  it('have no value text for an HTML string, and no value range for a missing value', () => {
    const text = 'digraph { a [label=<b>, color=, shape] }';

    expect(buildModel(text).sites.map(({ name, value, valueStart, valueEnd }) => [name, value, valueStart, valueEnd]))
      .toEqual([['label', null, 19, 22], ['color', null, null, null], ['shape', null, null, null]]);
  });

  it('read a value of joined strings as one text over the whole range', () => {
    expect(sites('digraph { label = "a" + "b" }')).toEqual(['graph label=ab@18']);
  });

  it('read every list of a statement, and every attribute of a list', () => {
    expect(sites('digraph { a -> b [c=d e=f; g=h] [i=j] }')).toEqual([
      'edge c=d@20', 'edge e=f@24', 'edge g=h@29', 'edge i=j@35',
    ]);
  });

  it('skip the list after a subgraph on its own, which applies to nothing', () => {
    expect(sites('digraph { { a } [b=c] }')).toEqual([]);
  });

  it('come in the order of the text', () => {
    const starts = buildModel('digraph { a=b; subgraph s { c=d; e [f=g] } h -> { i=j } [k=l]; m=n }').sites.map(
      ({ nameStart }) => nameStart,
    );

    expect(starts).toEqual([...starts].sort((x, y) => x - y));
    expect(starts).toHaveLength(6);
  });
});

describe('node occurrences', () => {
  it('count a and "a" as one node, and A as another', () => {
    const model = buildModel('digraph { a -> "a" -> A }');
    const named = (name: string): string[] =>
      model.nodes.filter((occurrence) => occurrence.name === name).map((occurrence) => written(model, occurrence));

    expect(named('a')).toEqual(['a', '"a"']);
    expect(named('A')).toEqual(['A']);
    expect(model.nodes).toHaveLength(3);
  });

  it('cover the id only, never the port', () => {
    const model = buildModel('digraph { a:n -> b:s:w }');

    expect(model.nodes).toEqual([
      { name: 'a', start: 10, end: 11, html: false },
      { name: 'b', start: 17, end: 18, html: false },
    ]);
  });

  it('are found in node statements, edge statements and subgraphs, at any depth', () => {
    expect(nodes('digraph { a; b, c [x=y]; d -> { e f -> g } -> h; subgraph s { i; { j } } }')).toEqual([
      'a@10', 'b@13', 'c@16', 'd@25', 'e@32', 'f@34', 'g@39', 'h@46', 'i@62', 'j@67',
    ]);
  });

  it('are not the names of graphs, subgraphs, attributes or values', () => {
    expect(nodes('digraph G { subgraph s { } subgraph cluster_c { } a = b; node [c=d]; e [f=g] }')).toEqual(['e@69']);
  });

  it('read joined strings as one name over the whole range', () => {
    const model = buildModel('digraph { "a" + "b" -> ab }');

    expect(model.nodes.map(({ name }) => name)).toEqual(['ab', 'ab']);
    expect(written(model, model.nodes[0] as NodeOccurrence)).toBe('"a" + "b"');
  });

  it('mark an HTML name, which is another node than the same text in quotes', () => {
    expect(buildModel('digraph { <b> -> "<b>" }').nodes).toEqual([
      { name: '<b>', start: 10, end: 13, html: true },
      { name: '<b>', start: 17, end: 22, html: false },
    ]);
  });

  it('read numerals as names', () => {
    expect(nodes('digraph { 1 -> -2.5 -> 1 }')).toEqual(['1@10', '-2.5@15', '1@23']);
  });
});

describe('edge operators', () => {
  it('are listed with their ranges, at any depth', () => {
    expect(buildModel('digraph { a -> b -- c; subgraph { d -- e } -> f }').edgeOps).toEqual([
      { op: '->', start: 12, end: 14 },
      { op: '--', start: 17, end: 19 },
      { op: '--', start: 36, end: 38 },
      { op: '->', start: 43, end: 45 },
    ]);
  });

  it('are none in a graph without edges', () => {
    expect(buildModel('graph { a; b }').edgeOps).toEqual([]);
  });
});

describe('a text with syntax errors', () => {
  it('still gives the sites and nodes of the statements that parsed', () => {
    const model = buildModel('digraph { a -> ; b [color=red] @ c -> d [x= }');

    expect(model.errors.length).toBeGreaterThan(0);
    expect(model.nodes.map(({ name }) => name)).toEqual(['a', 'b', 'c', 'd']);
    expect(sites(model.text)).toEqual(['node color=red@26', 'edge x']);
    expect(model.edgeOps).toHaveLength(2);
  });

  it('gives the text, the tree and the errors of the parser', () => {
    const text = 'digraph { a -> }';
    const model = buildModel(text);

    expect(model.text).toBe(text);
    expect(model.tree).toMatchObject({ kind: 'file', start: 0, end: text.length });
    expect(model.errors).toEqual([
      { start: 14, end: 14, message: 'Expected a node or a subgraph after the edge operator.' },
    ]);
  });

  it('has nothing for a text without a graph', () => {
    expect(buildModel('a -> b [c=d]')).toMatchObject({ kind: null, strict: false, sites: [], nodes: [], edgeOps: [] });
  });

  it('reads a subgraph without a body as nothing, and goes on', () => {
    const model = buildModel('digraph { a -> subgraph s; b [c=d] }');

    expect(model.nodes.map(({ name }) => name)).toEqual(['a', 'b']);
    expect(sites(model.text)).toEqual(['node c=d@32']);
  });

  it('reads a string without its end as the last name or value', () => {
    expect(buildModel('digraph { a [label="abc').sites[0]).toMatchObject({ name: 'label', value: 'abc' });
    expect(buildModel('digraph { "abc').nodes).toEqual([{ name: 'abc', start: 10, end: 14, html: false }]);
  });
});

/** `[text, the source of each subgraph that is a cluster, in the order of the text]` */
const CLUSTER_CASES: [text: string, clusters: string[]][] = [
  ['digraph { subgraph cluster_a { x } subgraph s { y } { z } }', ['subgraph cluster_a { x }']],
  ['digraph { subgraph s { cluster=true } subgraph t { cluster=false } }', ['subgraph s { cluster=true }']],
  ['digraph { subgraph cluster_a { subgraph CLUSTER_B { } } }', ['subgraph cluster_a { subgraph CLUSTER_B { } }', 'subgraph CLUSTER_B { }']],
  ['digraph { a -> subgraph cluster_b { c } }', ['subgraph cluster_b { c }']],
  ['digraph { subgraph cluster_a', ['subgraph cluster_a']],
  ['digraph { subgraph s', []],
  ['digraph cluster_g { a }', []],
];

describe('clusters', () => {
  it.each(CLUSTER_CASES)('of %j are %j', (text, clusters) => {
    const model = buildModel(text);
    const inOrder = [...model.clusters].sort((a, b) => a.start - b.start);
    const found = inOrder.map(({ kind, start, end }) => `${kind}:${text.slice(start, end)}`);
    expect(found).toEqual(clusters.map((source) => `subgraph:${source}`));
  });
});
