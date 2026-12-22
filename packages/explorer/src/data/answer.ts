import { attributesOf, type GraphColumns, nameOf } from './columns.js';
import { type Details, type DetailsQuery, MAX_LISTED, type SearchQuery, type SearchResult } from './protocol.js';
import { search } from './search.js';

/** Answers one question about the open graph, inside the worker. */
export function answer(columns: GraphColumns, query: SearchQuery | DetailsQuery): SearchResult | Details {
  const namesOf = (nodes: Iterable<number>) => Array.from(nodes, (node) => nameOf(columns, node));
  if (query.type === 'search') {
    const nodes = search(columns, query.text);
    return { nodes, names: namesOf(nodes.subarray(0, MAX_LISTED)) };
  }
  const attributes = attributesOf(query.kind === 'node' ? columns.nodes : columns.edges, query.index);
  return { names: namesOf(query.nodes), attributes };
}
