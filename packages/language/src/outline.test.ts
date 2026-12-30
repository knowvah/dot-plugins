import { describe, expect, it } from 'vitest';
import { cases } from '../test/helpers/fixtures.js';
import type { Fold } from './folding.js';
import { folds } from './folding.js';
import { buildModel } from './model.js';
import { outline, OUTLINE_KINDS, type OutlineEntry } from './outline.js';

/** An outline as indented lines of `kind name@start`. */
function lines(entries: readonly OutlineEntry[], depth = 0): string[] {
  return entries.flatMap(({ kind, name, start, children }) => [
    `${'  '.repeat(depth)}${kind} ${name}@${start}`,
    ...lines(children, depth + 1),
  ]);
}

const outlineOf = (text: string): string[] => lines(outline(buildModel(text)));

/** `[text, its outline]` */
const OUTLINE_CASES: [text: string, expected: string[]][] = [
  ['digraph G { }', ['graph G@8']],
  ['digraph { }', ['graph digraph@0']],
  ['strict graph { }', ['graph graph@7']],
  ['Strict DiGraph "my graph" { }', ['graph my graph@15']],
  ['strict { a }', ['graph strict@0', '  node a@9']],
  ['digraph', ['graph digraph@0']],
  ['', []],
  ['{ a -> b }', []],
  ['// nothing here', []],
  ['digraph { a -> b -> a; b -> c }', ['graph digraph@0', '  node a@10', '  node b@15', '  node c@28']],
  ['digraph { a:n -> "b c":p:s }', ['graph digraph@0', '  node a@10', '  node b c@17']],
  ['digraph { "a"; a; <a>; <a> }', ['graph digraph@0', '  node a@10', '  node <a>@18']],
  ['digraph { a [label=x]; node [shape=box]; rankdir=LR }', ['graph digraph@0', '  node a@10']],
  [
    'digraph { subgraph s { a } subgraph cluster_c { b } { c } subgraph { d } }',
    [
      'graph digraph@0',
      '  subgraph s@19',
      '    node a@23',
      '  cluster cluster_c@36',
      '    node b@48',
      '  subgraph subgraph@52',
      '    node c@54',
      '  subgraph subgraph@58',
      '    node d@69',
    ],
  ],
  ['digraph { subgraph s { cluster=true; a } }', ['graph digraph@0', '  cluster s@19', '    node a@37']],
  [
    'digraph { a -> { b c } -> subgraph cluster_x { d } }',
    ['graph digraph@0', '  node a@10', '  subgraph subgraph@15', '    node b@17', '    node c@19', '  cluster cluster_x@35', '    node d@47'],
  ],
  [
    'digraph { subgraph cluster_a { subgraph cluster_b { x } y } }',
    ['graph digraph@0', '  cluster cluster_a@19', '    cluster cluster_b@40', '      node x@52', '    node y@56'],
  ],
  ['digraph { subgraph cluster_a { x } x; y }', ['graph digraph@0', '  cluster cluster_a@19', '    node x@31', '  node y@38']],
  ['digraph { x; subgraph cluster_a { x; y } }', ['graph digraph@0', '  node x@10', '  cluster cluster_a@22', '    node y@37']],
  ['digraph { subgraph cluster_a', ['graph digraph@0', '  cluster cluster_a@19']],
  ['digraph { a [color=red\n b -> c }', ['graph digraph@0', '  node a@10', '  node b@24', '  node c@29']],
  ['digraph { a -> ; ; b }', ['graph digraph@0', '  node a@10', '  node b@19']],
  ['digraph { a } digraph { b }', ['graph digraph@0', '  node a@10']],
];

describe('outline', () => {
  it.each(OUTLINE_CASES)('of %j', (text, expected) => {
    expect(outlineOf(text)).toEqual(expected);
  });

  it('has four kinds', () => {
    expect(OUTLINE_KINDS).toEqual(['graph', 'cluster', 'subgraph', 'node']);
  });

  it('puts clusters and nodes under the graph, each node under the block it is first in', () => {
    const [graph] = outline(buildModel('digraph G { subgraph cluster_a { x } subgraph cluster_b { y } z }'));
    expect(graph).toEqual({
      kind: 'graph',
      name: 'G',
      start: 8,
      children: [
        { kind: 'cluster', name: 'cluster_a', start: 21, children: [{ kind: 'node', name: 'x', start: 33, children: [] }] },
        { kind: 'cluster', name: 'cluster_b', start: 46, children: [{ kind: 'node', name: 'y', start: 58, children: [] }] },
        { kind: 'node', name: 'z', start: 62, children: [] },
      ],
    });
  });

  it('lists a node that is written three times once, where it is first written', () => {
    expect(outlineOf('digraph { n -> a; subgraph s { n } n [shape=box] }')).toEqual([
      'graph digraph@0',
      '  node n@10',
      '  node a@15',
      '  subgraph s@27',
    ]);
  });
});

describe('the shared cases', () => {
  const shared = cases<{ outline: OutlineEntry[]; folds: Fold[] }>('structure');

  it('are at least 6, one of them with a syntax error', () => {
    expect(shared.length).toBeGreaterThanOrEqual(6);
    expect(shared.some(({ text }) => buildModel(text).errors.length > 0)).toBe(true);
  });

  it.each(shared)('$name', ({ text, expected }) => {
    const model = buildModel(text);
    expect(outline(model)).toEqual(expected.outline);
    expect(folds(model)).toEqual(expected.folds);
  });
});
