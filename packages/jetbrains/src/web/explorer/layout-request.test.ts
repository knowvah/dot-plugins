// As `packages/vscode/src/layout-request.test.ts`: the same core, so the same cases.
import { readFileSync } from 'node:fs';
import { parse } from '@knowvah/dot-engine';
import { readGraph } from '@knowvah/dot-engine/api';
import { describe, expect, it, vi } from 'vitest';
import { layOut } from './layout-request.js';

/** The engines, from the table shared with Kotlin and checked against the VS Code extension's list. */
const { engines: BUILTIN_ENGINES } = JSON.parse(readFileSync(new URL('../../test/resources/engine-cases.json', import.meta.url), 'utf8')) as {
  engines: string[];
};

const encode = (text: string) => new TextEncoder().encode(text);
function nodesOf(reply: ReturnType<typeof layOut>) {
  if (!('source' in reply)) throw new Error(reply.error);
  return [...readGraph(parse(reply.source)).nodes()].map((node) => ({
    name: node.name, position: node.position(), attributes: Object.fromEntries([...node.attributes()].map(({ key, value }) => [key, value])),
  }));
}

/** These draw a graph with the positions it has, so they cannot place nodes. */
const NOP_ENGINES = BUILTIN_ENGINES.filter((engine) => engine.startsWith('nop'));
const PLACING_ENGINES = BUILTIN_ENGINES.filter((engine) => !NOP_ENGINES.includes(engine));

describe('layOut', () => {
  it('knows eight engines that place nodes and the three that do not', () => {
    expect(PLACING_ENGINES).toHaveLength(8);
    expect(NOP_ENGINES).toEqual(['nop', 'nop1', 'nop2']);
  });

  it.each(PLACING_ENGINES)('gives every node a place with %s, and keeps its attributes', (engine) => {
    const nodes = nodesOf(layOut({ source: encode('digraph { a [HOST="é"]; b; c; a -> b -> c; a -> c }'), engine }));
    expect(nodes.map(({ name }) => name).sort()).toEqual(['a', 'b', 'c']);
    expect(nodes.find(({ name }) => name === 'a')!.attributes['HOST']).toBe('é');
    const places = new Set(nodes.map(({ position }) => `${position!.x},${position!.y}`));
    expect(places.size).toBe(3);
  });

  // Every kind of label and shape, because each is measured in its own way.
  const LABELLED = `digraph {
    graph [label=title rankdir=LR]; node [shape=point label=""]; edge [fontsize=10]
    subgraph cluster_x { label=group; r [shape=record label="{one|<p> two}"] }
    h [shape=plain label=<<table><tr><td>cell</td></tr></table>>]
    a -> b [label=box arrowhead=box headlabel=head taillabel=tail]
    b -> r:p [xlabel=outside]; r -> h [label=<<b>bold</b>>]
  }`;
  it.each(PLACING_ENGINES)('lays out labels of every kind with %s', (engine) => {
    const nodes = nodesOf(layOut({ source: encode(LABELLED), engine }));
    expect(nodes.map(({ name }) => name).sort()).toEqual(['a', 'b', 'h', 'r']);
    expect(nodes.filter(({ position }) => position === null)).toEqual([]);
  });

  it.each(PLACING_ENGINES)('gives the exact drawing of every node and edge with %s', (engine) => {
    const reply = layOut({ source: encode('digraph { a -> b [color=red] }'), engine });
    if (!('source' in reply)) throw new Error(reply.error);
    const graph = readGraph(parse(reply.source));
    const drawn = (item: { attributes(): Iterable<{ key: string }> }) => [...item.attributes()].some(({ key }) => key === '_draw_');
    expect([...graph.nodes()].map(drawn)).toEqual([true, true]);
    // Patchwork fills the page with nodes, and draws no edges.
    expect([...graph.edges()].map(drawn)).toEqual([engine !== 'patchwork']);
  });

  it.each(NOP_ENGINES)('keeps the places in the file with %s, and adds the exact drawing', (engine) => {
    const nodes = nodesOf(layOut({ source: encode('digraph { a [pos="0,0"]; b [pos="100,40"]; a -> b }'), engine }));
    const [a, b] = nodes.map(({ position }) => position!) as [{ x: number; y: number }, { x: number; y: number }];
    expect([b.x - a.x, b.y - a.y]).toEqual([100, 40]);
    expect(nodes.every(({ attributes }) => '_draw_' in attributes)).toBe(true);
  });

  it.each(NOP_ENGINES)('says which node has no position with %s', (engine) => {
    expect(layOut({ source: encode('digraph { a [pos="0,0"]; a -> b }'), engine })).toEqual({
      error: expect.stringMatching(/^node b .*has no position/),
    });
  });

  it('gives the place of a syntax error, and prints nothing', () => {
    const print = [vi.spyOn(console, 'error'), vi.spyOn(console, 'warn'), vi.spyOn(console, 'log')];
    expect(layOut({ source: encode('graph {\n a -- }'), engine: 'dot' })).toEqual({ error: expect.stringMatching(/^Line 2, column \d+: /) });
    print.forEach((spy) => expect(spy).not.toHaveBeenCalled());
    vi.restoreAllMocks();
  });

  it('reports an unknown engine', () => {
    expect(layOut({ source: encode('graph { a }'), engine: 'nope' })).toEqual({ error: expect.stringContaining('nope') });
  });
});
