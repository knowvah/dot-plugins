/**
 * What an outline of a DOT text shows: the graph, its clusters and subgraphs, and each node where it is
 * first written. Edges are not in it.
 */
import { idText, isHtmlId } from './ids.js';
import type { DotModel } from './model.js';
import { KEYWORDS, type Token, type TokenType } from './token.js';
import { childNodes, isNode, type TreeNode } from './tree.js';

export const OUTLINE_KINDS = ['graph', 'cluster', 'subgraph', 'node'] as const;

export type OutlineKind = (typeof OUTLINE_KINDS)[number];

export interface OutlineEntry {
  readonly kind: OutlineKind;
  /** A graph without a name has its keyword here; a subgraph without one, `subgraph`. */
  readonly name: string;
  /** Where the name starts and ends, or the keyword or brace when there is no name. */
  readonly start: number;
  readonly end: number;
  /**
   * The whole entry: a graph or subgraph from its first keyword or brace to its closing brace, or to where
   * the text gives out; a node's name.
   */
  readonly rangeStart: number;
  readonly rangeEnd: number;
  readonly children: readonly OutlineEntry[];
}

const KEYWORD_TYPES: ReadonlySet<TokenType> = new Set(KEYWORDS);
/** The name of a subgraph that has none. */
const UNNAMED_SUBGRAPH = 'subgraph';

type Named = Pick<OutlineEntry, 'name' | 'start' | 'end'>;

/** The first token of a node that has one, which every graph and subgraph does. */
function firstToken(node: TreeNode): Token {
  const [first] = node.children as [TreeNode | Token];
  return isNode(first) ? firstToken(first) : first;
}

const wholeOf = ({ start, end }: TreeNode): Pick<OutlineEntry, 'rangeStart' | 'rangeEnd'> => ({
  rangeStart: start,
  rangeEnd: end,
});

class OutlineBuilder {
  /** The nodes listed so far. A node is listed once, where it is first written. */
  private readonly listed = new Set<string>();

  constructor(private readonly model: DotModel) {}

  private source({ start, end }: TreeNode): string {
    return this.model.text.slice(start, end);
  }

  /** A graph is named by its id, else by its last keyword: `digraph`, `graph`, or `strict` when that is all. */
  graph(graph: TreeNode): OutlineEntry {
    const [id] = childNodes(graph, 'id');
    // A comment between the keyword and the body is a token of the graph too.
    const keywords = graph.children.filter((child): child is Token => !isNode(child) && KEYWORD_TYPES.has(child.type));
    const keyword = keywords[keywords.length - 1] as Token;
    const { type, start, end } = keyword;
    const named = id === undefined ? { name: type, start, end } : this.named(id);
    return { kind: 'graph', ...named, ...wholeOf(graph), children: this.bodyOf(graph) };
  }

  private named(id: TreeNode): Named {
    return { name: idText(this.source(id)), start: id.start, end: id.end };
  }

  /** A subgraph without a name is named `subgraph`, at its keyword or, without one, at its brace. */
  private unnamed(subgraph: TreeNode): Named {
    const { start, end } = firstToken(subgraph);
    return { name: UNNAMED_SUBGRAPH, start, end };
  }

  private bodyOf(owner: TreeNode): OutlineEntry[] {
    const entries: OutlineEntry[] = [];
    const [body] = childNodes(owner, 'body');
    for (const statement of body === undefined ? [] : childNodes(body)) {
      for (const child of childNodes(statement)) {
        if (child.kind === 'subgraph') entries.push(this.subgraph(child));
        else if (child.kind === 'nodeId') this.node(child, entries);
      }
    }
    return entries;
  }

  private subgraph(subgraph: TreeNode): OutlineEntry {
    const [id] = childNodes(subgraph, 'id');
    const named = id === undefined ? this.unnamed(subgraph) : this.named(id);
    const kind = this.model.clusters.has(subgraph) ? 'cluster' : 'subgraph';
    return { kind, ...named, ...wholeOf(subgraph), children: this.bodyOf(subgraph) };
  }

  /** An HTML string is another node than the same text in quotes, so the two are listed apart. */
  private node(nodeId: TreeNode, entries: OutlineEntry[]): void {
    const [id] = childNodes(nodeId, 'id') as [TreeNode];
    const source = this.source(id);
    const named = this.named(id);
    const { name } = named;
    const key = `${isHtmlId(source) ? 'html' : 'text'}:${name}`;
    if (this.listed.has(key)) return;
    this.listed.add(key);
    entries.push({ kind: 'node', ...named, ...wholeOf(id), children: [] });
  }
}

/** The outline of `model`: one entry for the graph, or none when the text has no graph. */
export function outline(model: DotModel): OutlineEntry[] {
  const [graph] = childNodes(model.tree, 'graph');
  return graph === undefined ? [] : [new OutlineBuilder(model).graph(graph)];
}
