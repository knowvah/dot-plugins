import { parse } from '@knowvah/dot-engine';
import { readGraph } from '@knowvah/dot-engine/api';
import { describe, expect, it, vi } from 'vitest';
import { layOut } from './layout-request.js';
import { BUILTIN_ENGINES } from './preview.js';

const encode = (text: string) => new TextEncoder().encode(text);
function nodesOf(reply: ReturnType<typeof layOut>) {
  if (!('source' in reply)) throw new Error(reply.error);
  return [...readGraph(parse(reply.source)).nodes()].map((node) => ({
    name: node.name, position: node.position(), attributes: Object.fromEntries([...node.attributes()].map(({ key, value }) => [key, value])),
  }));
}

describe('layOut', () => {
  it.each(BUILTIN_ENGINES)('gives every node a place with %s, and keeps its attributes', (engine) => {
    const nodes = nodesOf(layOut({ source: encode('digraph { a [HOST="é"]; b; c; a -> b -> c; a -> c }'), engine }));
    expect(nodes.map(({ name }) => name).sort()).toEqual(['a', 'b', 'c']);
    expect(nodes.find(({ name }) => name === 'a')!.attributes.HOST).toBe('é');
    const places = new Set(nodes.map(({ position }) => `${position!.x},${position!.y}`));
    expect(places.size).toBe(3);
  });

  it('gives the place of a syntax error, and prints nothing', () => {
    const print = [vi.spyOn(console, 'error'), vi.spyOn(console, 'warn'), vi.spyOn(process.stderr, 'write')];
    expect(layOut({ source: encode('graph {\n a -- }'), engine: 'dot' })).toEqual({ error: expect.stringMatching(/^Line 2, column \d+: /) });
    print.forEach((spy) => expect(spy).not.toHaveBeenCalled());
    vi.restoreAllMocks();
  });

  it('reports an unknown engine', () => {
    expect(layOut({ source: encode('graph { a }'), engine: 'nope' })).toEqual({ error: expect.stringContaining('nope') });
  });
});
