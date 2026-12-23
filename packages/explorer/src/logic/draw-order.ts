import type { SceneData } from '../data/extract.js';

/** One number for any item: nodes come first, then edges. */
export const edgeId = ({ nodeCount }: Pick<SceneData, 'nodeCount'>, edge: number): number => nodeCount + edge;

/**
 * The place of every item in the order Graphviz draws them, by the item's number. Later ones cover earlier ones.
 * Each node is followed by its outgoing edges, and each of those comes after the node it leads to.
 */
export function drawOrder({ nodeCount, edgeCount, edges }: Pick<SceneData, 'nodeCount' | 'edgeCount' | 'edges'>): Uint32Array {
  const starts = new Uint32Array(nodeCount + 1);
  for (let edge = 0; edge < edgeCount; edge++) starts[edges[edge * 2]! + 1]!++;
  for (let node = 0; node < nodeCount; node++) starts[node + 1]! += starts[node]!;
  const outgoing = new Uint32Array(edgeCount);
  const next = starts.slice();
  for (let edge = 0; edge < edgeCount; edge++) outgoing[next[edges[edge * 2]!]!++] = edge;

  /** Counted from 1, so that 0 means not placed yet. */
  const places = new Uint32Array(nodeCount + edgeCount);
  let last = 0;
  const place = (id: number) => {
    if (places[id] === 0) places[id] = ++last;
  };
  for (let node = 0; node < nodeCount; node++) {
    place(node);
    for (const edge of outgoing.subarray(starts[node], starts[node + 1])) {
      place(edges[edge * 2 + 1]!);
      place(edgeId({ nodeCount }, edge));
    }
  }
  return places;
}
