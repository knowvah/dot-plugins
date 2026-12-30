/**
 * What an outline of a DOT text shows: the graph, its clusters and subgraphs, and each node where it is
 * first written. Edges are not in it.
 */
import { idText, isHtmlId } from './ids.js';
import type { DotModel } from './model.js';
import type { Token } from './token.js';
import { childNodes, isNode, type TreeNode } from './tree.js';

export const OUTLINE_KINDS = ['graph', 'cluster', 'subgraph', 'node'] as const;

export type OutlineKind = (typeof OUTLINE_KINDS)[number];

export interface OutlineEntry {
  readonly kind: OutlineKind;
  /** A graph without a name has its keyword here; a subgraph without one, `subgraph`. */
  readonly name: string;
  /** Where the name starts, or the keyword or brace when there is no name. */
  readonly start: number;
  readonly children: readonly OutlineEntry[];
}

/** The name of a subgraph that has none. */
const UNNAMED_SUBGRAPH = 'subgraph';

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
    const keywords = graph.children.filter((child): child is Token => !isNode(child) && child.type !== 'whitespace');
    const keyword = keywords[keywords.length - 1] as Token;
    const named = id === undefined ? { name: keyword.type, start: keyword.start } : this.named(id);
    return { kind: 'graph', ...named, children: this.bodyOf(graph) };
  }

  private named(id: TreeNode): Pick<OutlineEntry, 'name' | 'start'> {
    return { name: idText(this.source(id)), start: id.start };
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
    const named = id === undefined ? { name: UNNAMED_SUBGRAPH, start: subgraph.start } : this.named(id);
    const kind = this.model.clusters.has(subgraph) ? 'cluster' : 'subgraph';
    return { kind, ...named, children: this.bodyOf(subgraph) };
  }

  /** An HTML string is another node than the same text in quotes, so the two are listed apart. */
  private node(nodeId: TreeNode, entries: OutlineEntry[]): void {
    const [id] = childNodes(nodeId, 'id') as [TreeNode];
    const source = this.source(id);
    const { name, start } = this.named(id);
    const key = `${isHtmlId(source) ? 'html' : 'text'}:${name}`;
    if (this.listed.has(key)) return;
    this.listed.add(key);
    entries.push({ kind: 'node', name, start, children: [] });
  }
}

/** The outline of `model`: one entry for the graph, or none when the text has no graph. */
export function outline(model: DotModel): OutlineEntry[] {
  const [graph] = childNodes(model.tree, 'graph');
  return graph === undefined ? [] : [new OutlineBuilder(model).graph(graph)];
}
