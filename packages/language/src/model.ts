/**
 * What the features ask about a DOT text: the kind of graph, every attribute with the place it is written in,
 * every occurrence of a node, and the edge operators. Read from the tree of the tolerant parser, so a text with
 * syntax errors still gives everything that parsed.
 */
import { idText, isHtmlId } from './ids.js';
import { parse } from './parser.js';
import type { Place } from './table.js';
import type { Token } from './token.js';
import { childNodes, isNode, type ParseError, type TreeNode } from './tree.js';

export type GraphKind = 'graph' | 'digraph';

/** One `name=value`, in a body or in a list. */
export interface AttributeSite {
  /** The text of the name: `"color"` is `color`. */
  readonly name: string;
  readonly nameStart: number;
  readonly nameEnd: number;
  /** The text of the value; null for an HTML string and for a missing value. */
  readonly value: string | null;
  /** The range of the value; null when the value is missing. */
  readonly valueStart: number | null;
  readonly valueEnd: number | null;
  readonly place: Place;
}

/** A node id where it is written. The range is the id only, never its port. */
export interface NodeOccurrence {
  /** The text of the id: `a` and `"a"` are the same node. */
  readonly name: string;
  readonly start: number;
  readonly end: number;
  /** True for an HTML string, which is another node than the same text in quotes. */
  readonly html: boolean;
}

export interface EdgeOperator {
  readonly op: '->' | '--';
  readonly start: number;
  readonly end: number;
}

export interface DotModel {
  readonly text: string;
  readonly tree: TreeNode;
  readonly errors: readonly ParseError[];
  /** Null when the text has no `graph` or `digraph` keyword. */
  readonly kind: GraphKind | null;
  readonly strict: boolean;
  /** In the order of the text. */
  readonly sites: readonly AttributeSite[];
  readonly nodes: readonly NodeOccurrence[];
  readonly edgeOps: readonly EdgeOperator[];
  /** The `subgraph` nodes of the tree that are clusters. */
  readonly clusters: ReadonlySet<TreeNode>;
}

const CLUSTER_PREFIX = 'cluster';
const CLUSTER_ATTRIBUTE = 'cluster';
/** The words Graphviz reads as true; a number is true when it is not zero. */
const TRUE_WORDS: ReadonlySet<string> = new Set(['true', 'yes']);

/** Graphviz's reading of a boolean value. What it does not know is false. */
function isTrue(value: string | null): boolean {
  if (value === null) return false;
  if (TRUE_WORDS.has(value.toLowerCase())) return true;
  return /^\d/.test(value) && Number.parseInt(value, 10) !== 0;
}

/** True for the name of a cluster: it starts with `cluster`, in any letter case. */
export function isClusterName(name: string): boolean {
  return name.toLowerCase().startsWith(CLUSTER_PREFIX);
}

/** A site whose place is not known yet: the place of a body depends on the attributes in it. */
type PendingSite = Omit<AttributeSite, 'place'>;

class ModelBuilder {
  readonly sites: AttributeSite[] = [];
  readonly nodes: NodeOccurrence[] = [];
  readonly edgeOps: EdgeOperator[] = [];
  readonly clusters = new Set<TreeNode>();

  constructor(private readonly text: string) {}

  private source(node: TreeNode): string {
    return this.text.slice(node.start, node.end);
  }

  /** The statements of a body. `place` is where an attribute written in the body itself belongs. */
  body(body: TreeNode, place: Place): void {
    for (const statement of childNodes(body)) this.statement(statement, place);
  }

  private statement(statement: TreeNode, place: Place): void {
    const { kind } = statement;
    if (kind === 'attribute') this.sites.push({ ...this.site(statement), place });
    else if (kind === 'attributeStatement') this.lists(statement, this.targetOf(statement, place));
    else if (kind === 'nodeStatement' || kind === 'edgeStatement') {
      this.operands(statement);
      this.lists(statement, kind === 'nodeStatement' ? 'node' : 'edge');
    }
    // A list after a subgraph on its own applies to nothing, so it gives no sites.
    else if (kind === 'subgraphStatement') this.operands(statement);
  }

  /** `graph [...]` belongs to the body it is in; `node [...]` and `edge [...]` to nodes and edges. */
  private targetOf(statement: TreeNode, place: Place): Place {
    const keyword = (statement.children[0] as Token).type;
    return keyword === 'node' || keyword === 'edge' ? keyword : place;
  }

  private lists(statement: TreeNode, place: Place): void {
    for (const list of childNodes(statement, 'attributeList')) {
      for (const attribute of childNodes(list, 'attribute')) this.sites.push({ ...this.site(attribute), place });
    }
  }

  private site(attribute: TreeNode): PendingSite {
    const [name, value] = childNodes(attribute, 'id') as [TreeNode, TreeNode | undefined];
    const valueSource = value === undefined ? null : this.source(value);
    return {
      name: idText(this.source(name)),
      nameStart: name.start,
      nameEnd: name.end,
      value: valueSource === null || isHtmlId(valueSource) ? null : idText(valueSource),
      valueStart: value?.start ?? null,
      valueEnd: value?.end ?? null,
    };
  }

  /** The node ids, subgraphs and edge operators of a statement, in the order of the text. */
  private operands(statement: TreeNode): void {
    for (const child of statement.children) {
      if (!isNode(child)) this.edgeOperator(child);
      else if (child.kind === 'nodeId') this.node(child);
      else if (child.kind === 'subgraph') this.subgraph(child);
    }
  }

  private edgeOperator({ type, start, end }: Token): void {
    if (type === 'directedEdge') this.edgeOps.push({ op: '->', start, end });
    else if (type === 'undirectedEdge') this.edgeOps.push({ op: '--', start, end });
  }

  private node(nodeId: TreeNode): void {
    const [id] = childNodes(nodeId, 'id') as [TreeNode];
    const source = this.source(id);
    this.nodes.push({ name: idText(source), start: id.start, end: id.end, html: isHtmlId(source) });
  }

  /**
   * A subgraph is a cluster when its name starts with `cluster`, in any letter case, or when it sets
   * `cluster` to true, as in Graphviz. The attributes of its body get their place once the body is read.
   */
  private subgraph(subgraph: TreeNode): void {
    const [name] = childNodes(subgraph, 'id');
    const named = name !== undefined && isClusterName(idText(this.source(name)));
    const [body] = childNodes(subgraph, 'body');
    const own = body === undefined ? [] : this.ownSites(body);
    if (!named && !this.setsCluster(own)) return;
    this.clusters.add(subgraph);
    this.replacePlace(own, 'cluster');
  }

  /** Reads the statements of a subgraph's body; returns the indexes of the sites that belong to the body itself. */
  private ownSites(body: TreeNode): number[] {
    const own: number[] = [];
    for (const statement of childNodes(body)) {
      const before = this.sites.length;
      this.statement(statement, 'subgraph');
      if (this.isOfBody(statement)) {
        for (let index = before; index < this.sites.length; index++) own.push(index);
      }
    }
    return own;
  }

  /** True for a statement whose attributes belong to the body it is in: `a=b` and `graph [...]`. */
  private isOfBody(statement: TreeNode): boolean {
    if (statement.kind === 'attribute') return true;
    return statement.kind === 'attributeStatement' && this.targetOf(statement, 'subgraph') === 'subgraph';
  }

  /** True when the last `cluster` attribute among the sites at `indexes` is true. */
  private setsCluster(indexes: readonly number[]): boolean {
    const values = indexes
      .map((index) => this.sites[index] as AttributeSite)
      .filter(({ name }) => name === CLUSTER_ATTRIBUTE);
    return isTrue(values[values.length - 1]?.value ?? null);
  }

  private replacePlace(indexes: readonly number[], place: Place): void {
    for (const index of indexes) this.sites[index] = { ...(this.sites[index] as AttributeSite), place };
  }
}

/** The kind keyword of the graph node, and whether `strict` stands before it. */
function header(graph: TreeNode | undefined): Pick<DotModel, 'kind' | 'strict'> {
  const keywords = (graph?.children ?? []).filter((child): child is Token => !isNode(child)).map(({ type }) => type);
  const kind = keywords.find((type): type is GraphKind => type === 'graph' || type === 'digraph');
  return { kind: kind ?? null, strict: keywords.includes('strict') };
}

/** Parse `text` and read the model from its tree. Never throws. */
export function buildModel(text: string): DotModel {
  const { root, errors } = parse(text);
  const [graph] = childNodes(root, 'graph');
  const builder = new ModelBuilder(text);
  const [body] = graph === undefined ? [] : childNodes(graph, 'body');
  if (body !== undefined) builder.body(body, 'graph');
  const { sites, nodes, edgeOps, clusters } = builder;
  return { text, tree: root, errors, ...header(graph), sites, nodes, edgeOps, clusters };
}
