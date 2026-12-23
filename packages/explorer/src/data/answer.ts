import { attributesOf, drawingsOf, type GraphColumns, nameOf } from './columns.js';
import type { FocusedGraph } from './focus.js';
import { type Answer, MAX_LISTED, type Query } from './protocol.js';
import { search } from './search.js';

/** What the worker keeps of a file, to answer questions. */
export interface OpenFile {
  columns: GraphColumns;
  focus(node: number, from?: number): FocusedGraph;
}

/** Answers one question about the open graph, inside the worker. */
export function answer({ columns, focus }: OpenFile, query: Query): Answer {
  if (query.type === 'focus') return focus(query.node, query.from);
  const namesOf = (nodes: Iterable<number>) => Array.from(nodes, (node) => nameOf(columns, node));
  if (query.type === 'search') {
    const nodes = search(columns, query.text);
    return { nodes, names: namesOf(nodes.subarray(0, MAX_LISTED)) };
  }
  if (query.type === 'drawings') {
    return {
      nodes: drawingsOf(columns.nodeDrawings, columns.nodes, query.nodes),
      edges: drawingsOf(columns.edgeDrawings, columns.edges, query.edges),
    };
  }
  const attributes = attributesOf(query.kind === 'node' ? columns.nodes : columns.edges, query.index);
  return { names: namesOf(query.nodes), attributes };
}
