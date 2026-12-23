import type { Attribute } from './columns.js';
import type { SceneData } from './extract.js';
import type { FocusedGraph } from './focus.js';

export type LoadStep = 'parsing' | 'preparing';
export type ItemKind = 'node' | 'edge';

export interface SearchQuery {
  type: 'search';
  text: string;
}
export interface SearchResult {
  /** Every match, in ascending order. */
  nodes: Uint32Array;
  /** Names of the first `MAX_LISTED` matches. */
  names: string[];
}
export interface DetailsQuery {
  type: 'details';
  kind: ItemKind;
  index: number;
  /** Nodes whose names are wanted as well: the node itself, or both ends of an edge. */
  nodes: number[];
}
export interface Details {
  /** In the order of the query's `nodes`. */
  names: string[];
  attributes: Attribute[];
}

export interface DrawingsQuery {
  type: 'drawings';
  nodes: Uint32Array;
  edges: Uint32Array;
}
/** Lists of `xdot` steps for each item, in the order of the query. */
export interface Drawings {
  nodes: string[][];
  edges: string[][];
}
/** What the graph looks like around a node. */
export interface FocusQuery {
  type: 'focus';
  node: number;
  /** The node that has the focus now. Missing while the graph is shown as in the file. */
  from?: number | undefined;
}
export type Query = SearchQuery | DetailsQuery | DrawingsQuery | FocusQuery;
export type Answer = SearchResult | Details | Drawings | FocusedGraph;

/** Naming more than this many matches helps nobody, and there may be 100,000. */
export const MAX_LISTED = 100;

/** The page opens one file per worker, then asks about it. */
export type WorkerRequest = { type: 'open'; bytes: ArrayBuffer } | { type: 'ask'; id: number; query: Query };

/** `index` finds nodes and `edgeIndex` the boxes around edges. Null when there are none. */
export interface ReadyReply {
  type: 'ready';
  scene: SceneData;
  index: ArrayBuffer | null;
  edgeIndex: ArrayBuffer | null;
}
export type FinalReply =
  | ReadyReply
  | { type: 'needs-layout'; nodes: number; positioned: number }
  | { type: 'error'; message: string; line?: number; column?: number };

export type WorkerReply =
  | { type: 'progress'; step: LoadStep }
  | FinalReply
  | { type: 'answer'; id: number; answer: Answer };
