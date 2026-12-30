/**
 * The syntax tree of a DOT text, and the builder the parser fills it with. A tree holds every token of the text,
 * white space and comments included, so the text of its leaves, joined, is the input.
 *
 * The node kinds are also the names the JetBrains plugin gives its PSI elements.
 */
import { isTrivia, isUnterminated, type Token, type TokenType } from './token.js';

export const NODE_KINDS = [
  /** The whole text: white space, at most one `graph`, and `trailing`. */
  'file',
  /** `strict? (graph | digraph) id? body`. */
  'graph',
  /** `{ statements }`, of a graph or a subgraph. */
  'body',
  /** `(subgraph id?)? body`. */
  'subgraph',
  /** `(graph | node | edge) [...]`. */
  'attributeStatement',
  /** `name = value`, in a body or in a list. */
  'attribute',
  /** One or more node ids, with optional lists. */
  'nodeStatement',
  /** Node ids and subgraphs joined by edge operators, with optional lists. */
  'edgeStatement',
  /** A subgraph on its own, with optional lists. */
  'subgraphStatement',
  /** `[ attributes ]`. */
  'attributeList',
  /** `id (: id (: id)?)?`: a node with an optional port and compass point. */
  'nodeId',
  /** One identifier, numeral or string, or strings joined by `+`. */
  'id',
  /** Tokens the grammar has no place for. */
  'error',
  /** What follows the graph's closing brace. Graphviz does not read it, and neither does the parser. */
  'trailing',
] as const;

export type NodeKind = (typeof NODE_KINDS)[number];

export type TreeChild = TreeNode | Token;

export interface TreeNode {
  readonly kind: NodeKind;
  /** The start of the first token and the end of the last; equal when the node is empty. */
  readonly start: number;
  readonly end: number;
  readonly children: readonly TreeChild[];
}

/** A syntax error. A missing token gives an empty range, after the last token before the gap. */
export interface ParseError {
  readonly start: number;
  readonly end: number;
  readonly message: string;
}

/** The type of the token the parser looks at; `end` after the last one. */
export type Next = TokenType | 'end';

export function isNode(child: TreeChild): child is TreeNode {
  return 'kind' in child;
}

/** The children of `node` that are nodes, of one kind when `kind` is given. */
export function childNodes(node: TreeNode, kind?: NodeKind): TreeNode[] {
  return node.children.filter((child): child is TreeNode => isNode(child) && (kind === undefined || child.kind === kind));
}

/** Every token under `node`, in the order of the text. */
export function tokensOf(node: TreeNode): Token[] {
  return node.children.flatMap((child) => (isNode(child) ? tokensOf(child) : [child]));
}

interface OpenNode {
  kind: NodeKind;
  children: TreeChild[];
}

const UNTERMINATED_MESSAGES: Partial<Record<TokenType, string>> = {
  quotedString: 'This string has no closing quote.',
  htmlString: 'This HTML-like string has no closing ">".',
  blockComment: 'This comment has no closing "*/".',
};

/**
 * Builds a tree from tokens, the way the IntelliJ platform's builder does: the parser looks at the next token
 * that matters, opens and closes nodes around the tokens it takes, and reports errors. White space and comments
 * are placed without the parser seeing them: before a node that opens, they go to its parent.
 */
export class TreeBuilder {
  readonly errors: ParseError[] = [];
  private readonly open: OpenNode[] = [];
  /** The indexes in `tokens` of the tokens the parser sees. */
  private readonly seen: number[] = [];
  /** How many of `seen` are taken. */
  private taken = 0;
  /** How many of `tokens` are in the tree. */
  private placed = 0;
  /** The end of the last token taken: where a missing token is reported. */
  private lastEnd = 0;
  /** True once a string or comment without its end was reported. */
  private swallowed = false;

  constructor(
    private readonly text: string,
    private readonly tokens: readonly Token[],
  ) {
    tokens.forEach((token, index) => {
      if (!isTrivia(token.type) || this.unterminatedMessage(token) !== undefined) this.seen.push(index);
    });
  }

  /** The type of the token `steps` ahead of the next one, white space and comments not counted. */
  look(steps = 0): Next {
    const index = this.seen[this.taken + steps];
    return index === undefined ? 'end' : (this.tokens[index] as Token).type;
  }

  /** Start a node. What the parser takes until `closeNode` becomes its children. */
  openNode(kind: NodeKind): void {
    if (this.open.length > 0) this.placeTrivia();
    this.open.push({ kind, children: [] });
  }

  /** End the node opened last, as `kind` if given, and put it into its parent. */
  closeNode(kind?: NodeKind): TreeNode {
    const { kind: openedAs, children } = this.open.pop() as OpenNode;
    const first = children[0];
    const last = children[children.length - 1];
    const node: TreeNode = {
      kind: kind ?? openedAs,
      start: first?.start ?? this.lastEnd,
      end: last?.end ?? this.lastEnd,
      children,
    };
    this.open[this.open.length - 1]?.children.push(node);
    return node;
  }

  /** Take the next token into the open node. A string without its end is reported, unless `quiet`. */
  take(quiet = false): void {
    this.placeTrivia();
    const token = this.tokens[this.placed++] as Token;
    this.taken++;
    this.lastEnd = token.end;
    (this.open[this.open.length - 1] as OpenNode).children.push(token);
    const message = quiet ? undefined : this.unterminatedMessage(token);
    if (message !== undefined) this.unterminated(token.start, token.end, message);
  }

  private unterminated(start: number, end: number, message: string): void {
    this.swallowed = true;
    this.errors.push({ start, end, message });
  }

  /**
   * Report that something is missing here: after the last token taken. One place gets one such report, the
   * first: `a [` at the end of a text lacks its `]` and its `}`, and says the first. After a string or comment
   * without its end nothing is reported: that one has swallowed whatever is missing.
   */
  missing(message: string): void {
    const last = this.errors[this.errors.length - 1];
    if (this.swallowed || last?.start === this.lastEnd) return;
    this.errors.push({ start: this.lastEnd, end: this.lastEnd, message });
  }

  /**
   * Put the next token, and those after it up to one that `stop` accepts or the end, into an `error` node.
   * The caller makes sure there is a next token.
   */
  skip(message: string, stop: (next: Next) => boolean): void {
    this.openNode('error');
    const first = this.tokens[this.seen[this.taken] as number] as Token;
    do this.take(true);
    while (this.look() !== 'end' && !stop(this.look()));
    const { start, end } = this.closeNode();
    const unterminated = this.unterminatedMessage(first);
    if (unterminated === undefined) this.errors.push({ start, end, message });
    else this.unterminated(start, end, unterminated);
  }

  /** Close the root, with the white space and comments that are left. */
  finish(): TreeNode {
    this.placeTrivia();
    return this.closeNode();
  }

  /** Move the white space and comments in front of the next token into the open node. */
  private placeTrivia(): void {
    const until = this.seen[this.taken] ?? this.tokens.length;
    const { children } = this.open[this.open.length - 1] as OpenNode;
    while (this.placed < until) children.push(this.tokens[this.placed++] as Token);
  }

  /** What to say about a token that lacks its end. Only the last token of a text can. */
  private unterminatedMessage(token: Token): string | undefined {
    if (token.end !== this.text.length) return undefined;
    const message = UNTERMINATED_MESSAGES[token.type];
    if (message === undefined) return undefined;
    return isUnterminated(token.type, this.text.slice(token.start, token.end)) ? message : undefined;
  }
}
