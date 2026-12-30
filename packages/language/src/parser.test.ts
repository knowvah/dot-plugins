import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { cases } from '../test/helpers/fixtures.js';
import { tokenize } from './lexer.js';
import { MAX_NESTING, parse } from './parser.js';
import { isTrivia } from './token.js';
import { childNodes, isNode, tokensOf, type NodeKind, type TreeChild, type TreeNode } from './tree.js';

interface SyntaxExpectation {
  firstError: number | null;
}

const syntaxCases = cases<SyntaxExpectation>('syntax');
const tokenCases = cases<unknown>('tokens');

/** The tree without white space and comments: `kind(child child)`, a token as its text. */
function shape(text: string, child: TreeChild = parse(text).root): string {
  if (!isNode(child)) return text.slice(child.start, child.end);
  const inner = child.children.filter((c) => isNode(c) || !isTrivia(c.type)).map((c) => shape(text, c));
  return `${child.kind}(${inner.join(' ')})`;
}

/** The statements of the graph's body, each as its shape. */
function statements(text: string): string[] {
  const [graph] = childNodes(parse(text).root, 'graph');
  const [body] = childNodes(graph as TreeNode, 'body');
  return childNodes(body as TreeNode).map((statement) => shape(text, statement));
}

/** Every node of the tree with the given kind. */
function all(node: TreeNode, kind: NodeKind): TreeNode[] {
  return childNodes(node).flatMap((child) => [...(child.kind === kind ? [child] : []), ...all(child, kind)]);
}

const errorStarts = (text: string): number[] => parse(text).errors.map(({ start }) => start);

describe('the shared syntax fixtures', () => {
  it('are at least fifteen, valid and not', () => {
    expect(syntaxCases.length).toBeGreaterThanOrEqual(15);
    expect(syntaxCases.some(({ expected }) => expected.firstError === null)).toBe(true);
    expect(syntaxCases.some(({ expected }) => expected.firstError !== null)).toBe(true);
  });

  it.each(syntaxCases)('$name: the first error starts where expected', ({ text, expected }) => {
    expect(parse(text).errors[0]?.start ?? null).toBe(expected.firstError);
  });
});

describe('the files the JetBrains plugin tests with', () => {
  const read = (name: string): string =>
    readFileSync(new URL(`../../jetbrains/src/test/resources/fixtures/${name}`, import.meta.url), 'utf8');

  it.each(['small.dot', 'engine.dot', 'positioned.gv'])('%s has no error', (name) => {
    expect(parse(read(name)).errors).toEqual([]);
  });

  it('broken.dot has one, at its doubled edge operator', () => {
    const text = read('broken.dot');

    expect(parse(text).errors).toHaveLength(1);
    expect(parse(text).errors[0]?.start).toBe(text.indexOf('-> ->') + 2);
  });
});

describe('the tree', () => {
  it.each([...syntaxCases, ...tokenCases])('$name: holds every token of the text, in order', ({ text }) => {
    const { root } = parse(text);

    expect(tokensOf(root)).toEqual(tokenize(text));
    expect(tokensOf(root).map(({ start, end }) => text.slice(start, end)).join('')).toBe(text);
    expect(root).toMatchObject({ kind: 'file', start: 0, end: text.length });
  });

  it.each([...syntaxCases, ...tokenCases])('$name: gives each node the range of its children', ({ text }) => {
    const check = (node: TreeNode): void => {
      const first = node.children[0];
      const last = node.children[node.children.length - 1];
      expect(node.children.length, node.kind).toBeGreaterThan(0);
      expect([node.start, node.end]).toEqual([first?.start, last?.end]);
      childNodes(node).forEach(check);
    };

    childNodes(parse(text).root).forEach(check);
  });

  it('starts and ends a node at a token that is no white space or comment', () => {
    const text = '/* a */ digraph /* b */ { // c\n  a -> b /* d */ ; }  // e\n';
    const { root } = parse(text);
    const [graph] = childNodes(root, 'graph');

    expect(text.slice(graph?.start, graph?.end)).toBe('digraph /* b */ { // c\n  a -> b /* d */ ; }');
    expect(all(root, 'edgeStatement').map(({ start, end }) => text.slice(start, end))).toEqual(['a -> b']);
  });

  it('is an empty file node for an empty text', () => {
    expect(parse('')).toEqual({ root: { kind: 'file', start: 0, end: 0, children: [] }, errors: [] });
  });
});

describe('graphs', () => {
  it('reads the header: strict, the kind and the name', () => {
    expect(shape('strict digraph G { }')).toBe('file(graph(strict digraph id(G) body({ })))');
    expect(shape('graph { }')).toBe('file(graph(graph body({ })))');
    expect(shape('GRAPH "a" + "b" {}')).toBe('file(graph(GRAPH id("a" + "b") body({ })))');
  });

  it('does not parse what follows the closing brace, and reports nothing there', () => {
    const text = 'digraph { a } } [ digraph { -> } "open';

    expect(shape(text)).toBe(
      'file(graph(digraph body({ nodeStatement(nodeId(id(a))) })) trailing(} [ digraph { -> } "open))',
    );
    expect(parse(text).errors).toEqual([]);
  });

  it('accepts a text of white space and comments only', () => {
    expect(parse(' \n// nothing\n').errors).toEqual([]);
  });

  it('reports text before the graph, then reads the graph', () => {
    const text = 'foo bar digraph { a }';

    expect(shape(text)).toBe('file(error(foo bar) graph(digraph body({ nodeStatement(nodeId(id(a))) })))');
    expect(parse(text).errors).toEqual([
      { start: 0, end: 7, message: 'A DOT file starts with "graph" or "digraph".' },
    ]);
  });

  it('reports a second name once, and still reads the body', () => {
    const text = 'digraph G H I { a }';

    expect(shape(text)).toBe('file(graph(digraph id(G) error(H I) body({ nodeStatement(nodeId(id(a))) })))');
    expect(parse(text).errors).toEqual([{ start: 10, end: 13, message: 'Expected "{".' }]);
  });

  it('reports a header without a body at the end of the header', () => {
    expect(parse('strict graph G  ').errors).toEqual([{ start: 14, end: 14, message: 'Expected "{".' }]);
  });
});

describe('statements', () => {
  it('reads node, edge, attribute and subgraph statements', () => {
    expect(statements('digraph { a; b -> c; d = e; node [f=g]; subgraph s { h } }')).toEqual([
      'nodeStatement(nodeId(id(a)))',
      'edgeStatement(nodeId(id(b)) -> nodeId(id(c)))',
      'attribute(id(d) = id(e))',
      'attributeStatement(node attributeList([ attribute(id(f) = id(g)) ]))',
      'subgraphStatement(subgraph(subgraph id(s) body({ nodeStatement(nodeId(id(h))) })))',
    ]);
  });

  it('needs no separator between statements', () => {
    expect(statements('digraph { a b -> c d = e f }')).toEqual([
      'nodeStatement(nodeId(id(a)))',
      'edgeStatement(nodeId(id(b)) -> nodeId(id(c)))',
      'attribute(id(d) = id(e))',
      'nodeStatement(nodeId(id(f)))',
    ]);
  });

  it('reads a chain of edges with lists of nodes and subgraphs as operands', () => {
    expect(statements('digraph { a, b -> { c d } -> subgraph s { e } [x=y] [z=w] }')).toEqual([
      'edgeStatement(nodeId(id(a)) , nodeId(id(b)) -> ' +
        'subgraph(body({ nodeStatement(nodeId(id(c))) nodeStatement(nodeId(id(d))) })) -> ' +
        'subgraph(subgraph id(s) body({ nodeStatement(nodeId(id(e))) })) ' +
        'attributeList([ attribute(id(x) = id(y)) ]) attributeList([ attribute(id(z) = id(w)) ]))',
    ]);
  });

  it('reads a node with a port and a compass point', () => {
    expect(statements('digraph { a:p:n -> b:"q" c : d }')).toEqual([
      'edgeStatement(nodeId(id(a) : id(p) : id(n)) -> nodeId(id(b) : id("q")))',
      'nodeStatement(nodeId(id(c) : id(d)))',
    ]);
  });

  it('reads strings joined by +, as a name and as a value', () => {
    expect(statements('digraph { "a" + <b> + "c" -> d; "e" + "f" = "g" + "h" }')).toEqual([
      'edgeStatement(nodeId(id("a" + <b> + "c")) -> nodeId(id(d)))',
      'attribute(id("e" + "f") = id("g" + "h"))',
    ]);
  });

  it('reads the separators of a list, and several lists', () => {
    expect(statements('digraph { a [b=c d=e; f=g, h=i,] [] }')).toEqual([
      'nodeStatement(nodeId(id(a)) attributeList([ attribute(id(b) = id(c)) attribute(id(d) = id(e)) ; ' +
        'attribute(id(f) = id(g)) , attribute(id(h) = id(i)) , ]) attributeList([ ]))',
    ]);
  });

  it('reads a macro name after graph, node or edge, as Graphviz does', () => {
    expect(statements('digraph { edge x = [a=b] }')).toEqual([
      'attributeStatement(edge id(x) = attributeList([ attribute(id(a) = id(b)) ]))',
    ]);
  });

  it('reads a subgraph on its own with a list after it, as Graphviz does', () => {
    expect(statements('digraph { { a } [b=c] }')).toEqual([
      'subgraphStatement(subgraph(body({ nodeStatement(nodeId(id(a))) })) attributeList([ attribute(id(b) = id(c)) ]))',
    ]);
  });
});

describe('recovery in a body', () => {
  it('reports one error for a missing operand and still reads the next edge', () => {
    const text = 'digraph { a -> ; b -> c }';

    expect(parse(text).errors).toEqual([
      { start: 14, end: 14, message: 'Expected a node or a subgraph after the edge operator.' },
    ]);
    expect(statements(text)).toEqual([
      'edgeStatement(nodeId(id(a)) ->)',
      'edgeStatement(nodeId(id(b)) -> nodeId(id(c)))',
    ]);
  });

  it('goes on with the chain after a doubled operator', () => {
    const text = 'digraph { a -> -> b }';

    expect(errorStarts(text)).toEqual([14]);
    expect(statements(text)).toEqual(['edgeStatement(nodeId(id(a)) -> -> nodeId(id(b)))']);
  });

  it('puts tokens that fit nowhere into one error node, up to the next statement', () => {
    const text = 'digraph { a @ ] = b ; ; c }';

    expect(statements(text)).toEqual([
      'nodeStatement(nodeId(id(a)))',
      'error(@ ] =)',
      'nodeStatement(nodeId(id(b)))',
      'error(;)',
      'nodeStatement(nodeId(id(c)))',
    ]);
    expect(parse(text).errors).toEqual([
      { start: 12, end: 17, message: 'Expected a node, an edge, an attribute or a subgraph.' },
      { start: 22, end: 23, message: 'Expected a node, an edge, an attribute or a subgraph.' },
    ]);
  });

});

describe('recovery in a list', () => {
  it('reports an unclosed list once, where it should have closed, and reads the next statement', () => {
    const text = 'digraph {\n  a [color=red\n  b -> c\n}';

    expect(parse(text).errors).toEqual([
      { start: 24, end: 24, message: 'This "[" is never closed: expected "]".' },
    ]);
    expect(statements(text)).toEqual([
      'nodeStatement(nodeId(id(a)) attributeList([ attribute(id(color) = id(red))))',
      'edgeStatement(nodeId(id(b)) -> nodeId(id(c)))',
    ]);
  });

  it.each(['}', '{ a }', 'node [b=c]', 'subgraph s {}', '-> d', 'digraph', 'strict'])(
    'gives up a list at "%s", which no list can hold',
    (next) => {
      expect(errorStarts(`digraph { a [ ${next} }`)[0]).toBe(13);
    },
  );

  it('reports an attribute without a value and goes on with the list', () => {
    const text = 'digraph { a [b, c=, d=e] }';

    expect(statements(text)).toEqual([
      'nodeStatement(nodeId(id(a)) attributeList([ attribute(id(b)) , attribute(id(c) =) , attribute(id(d) = id(e)) ]))',
    ]);
    expect(parse(text).errors).toEqual([
      { start: 14, end: 14, message: 'Expected "=" and a value.' },
      { start: 18, end: 18, message: 'Expected a value after "=".' },
    ]);
  });

  it('puts what is no attribute into an error node inside the list', () => {
    const text = 'digraph { a [ = : b=c , , d=e ] }';

    expect(statements(text)).toEqual([
      'nodeStatement(nodeId(id(a)) attributeList([ error(= :) attribute(id(b) = id(c)) , error(,) ' +
        'attribute(id(d) = id(e)) ]))',
    ]);
    expect(errorStarts(text)).toEqual([14, 24]);
  });

});

describe('what is missing or has no end', () => {
  it('reports each unclosed brace once, at the end', () => {
    expect(parse('digraph { a { b { c').errors).toEqual([
      { start: 19, end: 19, message: 'This "{" is never closed: expected "}".' },
    ]);
  });

  it('reports one thing where several are missing in one place: the first', () => {
    expect(parse('digraph { a [').errors).toEqual([
      { start: 13, end: 13, message: 'This "[" is never closed: expected "]".' },
    ]);
    expect(parse('strict').errors).toEqual([
      { start: 6, end: 6, message: 'Expected "graph" or "digraph" after "strict".' },
    ]);
  });

  it.each([
    ['digraph { a -> b [x="abc ] }', 20, 'This string has no closing quote.'],
    ['digraph { a = <b<c> }', 14, 'This HTML-like string has no closing ">".'],
    ['digraph { a /* b }', 12, 'This comment has no closing "*/".'],
    ['digraph { a [b=c /* d ]}', 17, 'This comment has no closing "*/".'],
    ['digraph { "a" + "b', 16, 'This string has no closing quote.'],
    ['digraph /* a', 8, 'This comment has no closing "*/".'],
  ])('reports %s as one error: what has no end', (text, start, message) => {
    expect(parse(text).errors).toEqual([{ start, end: text.length, message }]);
  });

  it('reports nothing for an unclosed string or comment after the graph', () => {
    expect(parse('digraph {} "abc').errors).toEqual([]);
    expect(parse('digraph {} /* abc').errors).toEqual([]);
  });

  it.each([
    ['digraph { a: }', 12, 'Expected a port or a compass point after ":".'],
    ['digraph { a:b: }', 14, 'Expected a port or a compass point after ":".'],
    ['digraph { a, }', 12, 'Expected a node after ",".'],
    ['digraph { "a" + }', 15, 'Expected a string after "+".'],
    ['digraph { a = }', 13, 'Expected a value after "=".'],
    ['digraph { node }', 14, 'Expected "[" and a list of attributes.'],
    ['digraph { subgraph s }', 20, 'Expected "{".'],
    ['strict x', 6, 'Expected "graph" or "digraph" after "strict".'],
  ])('reports %s after the last token before the gap', (text, start, message) => {
    expect(parse(text).errors[0]).toEqual({ start, end: start, message });
  });

  it('sorts the errors by where they start', () => {
    const starts = errorStarts('x digraph y { a -> ; ] b [ = } "c');

    expect(starts).toEqual([...starts].sort((a, b) => a - b));
    expect(starts.length).toBeGreaterThan(3);
  });
});

describe('deep nesting', () => {
  const nested = (depth: number): string => `digraph ${'{ '.repeat(depth)}a -> b${' }'.repeat(depth)}`;

  it(`parses ${MAX_NESTING} bodies inside each other`, () => {
    const { root, errors } = parse(nested(MAX_NESTING));

    expect(errors).toEqual([]);
    expect(all(root, 'body')).toHaveLength(MAX_NESTING);
    expect(all(root, 'edgeStatement')).toHaveLength(1);
  });

  it('keeps a body that is deeper unparsed, and reports nothing in it', () => {
    const text = nested(MAX_NESTING + 3);
    const { root, errors } = parse(text);

    expect(errors).toEqual([]);
    expect(all(root, 'body')).toHaveLength(MAX_NESTING + 1);
    expect(all(root, 'edgeStatement')).toEqual([]);
    expect(tokensOf(root)).toEqual(tokenize(text));
  });

  it('reports the brace of an unparsed body that is never closed', () => {
    expect(parse(`digraph ${'{ '.repeat(MAX_NESTING + 2)}a`).errors).toHaveLength(1);
  });

  it('does not fail on ten thousand opening braces', () => {
    const text = `digraph ${'{'.repeat(10_000)}`;

    expect(parse(text).errors).toHaveLength(1);
    expect(parse(`digraph { ${'a -> '.repeat(10_000)} b }`).errors).toEqual([]);
    expect(parse(`digraph { a = ${'"b" + '.repeat(10_000)} "c" }`).errors).toEqual([]);
  });
});
