/**
 * The DOT parser: recursive descent, one method per rule of the grammar. It never fails and never stops early:
 * a text that is not DOT still gives a tree that holds every token, with the errors it met.
 *
 * The grammar is Graphviz's as dot-engine has it (`lib/cgraph/grammar.y`):
 *
 *   file       : graph? trailing
 *   graph      : 'strict'? ('graph' | 'digraph') id? body
 *   body       : '{' (statement ';'?)* '}'
 *   statement  : attributeStatement | attribute | compound
 *   attributeStatement : ('graph' | 'node' | 'edge') (id '=')? attributeList+
 *   attribute  : id '=' id
 *   compound   : simple (edgeop simple)* attributeList*
 *   simple     : subgraph | nodeId (',' nodeId)*
 *   subgraph   : ('subgraph' id?)? body
 *   nodeId     : id (':' id (':' id)?)?
 *   attributeList : '[' (attribute (';' | ',')?)* ']'
 *   id         : identifier | numeral | string ('+' string)*
 *
 * Where it reports an error, dot-engine refuses the text too (`engine-agreement.test.ts`). An edge operator
 * that does not fit the graph is not a syntax error here; it is a check of its own.
 *
 * The Kotlin parser of the JetBrains plugin mirrors this file rule for rule.
 */
import { tokenize } from './lexer.js';
import { TreeBuilder, type Next, type NodeKind, type ParseError, type TreeNode } from './tree.js';

export interface ParseResult {
  readonly root: TreeNode;
  /** Sorted by start. */
  readonly errors: readonly ParseError[];
}

/** A body nested deeper than this is kept unparsed, so that no text can exhaust the stack. */
export const MAX_NESTING = 256;

const MESSAGES = {
  graphExpected: 'A DOT file starts with "graph" or "digraph".',
  graphKeywordExpected: 'Expected "graph" or "digraph" after "strict".',
  leftBraceExpected: 'Expected "{".',
  rightBraceExpected: 'This "{" is never closed: expected "}".',
  statementExpected: 'Expected a node, an edge, an attribute or a subgraph.',
  listExpected: 'Expected "[" and a list of attributes.',
  rightBracketExpected: 'This "[" is never closed: expected "]".',
  attributeExpected: 'Expected an attribute, "name=value".',
  equalsExpected: 'Expected "=" and a value.',
  valueExpected: 'Expected a value after "=".',
  operandExpected: 'Expected a node or a subgraph after the edge operator.',
  nodeExpected: 'Expected a node after ",".',
  portExpected: 'Expected a port or a compass point after ":".',
  stringExpected: 'Expected a string after "+".',
} as const;

const STRING: ReadonlySet<Next> = new Set(['quotedString', 'htmlString']);
const ID_START: ReadonlySet<Next> = new Set(['identifier', 'numeral', ...STRING]);
const ATTRIBUTE_KEYWORD: ReadonlySet<Next> = new Set(['graph', 'node', 'edge']);
const SIMPLE_START: ReadonlySet<Next> = new Set([...ID_START, 'subgraph', 'leftBrace']);
const STATEMENT_START: ReadonlySet<Next> = new Set([...SIMPLE_START, ...ATTRIBUTE_KEYWORD]);
const GRAPH_START: ReadonlySet<Next> = new Set(['strict', 'graph', 'digraph']);
const EDGE_OPERATOR: ReadonlySet<Next> = new Set(['directedEdge', 'undirectedEdge']);
/** After an attribute without a value, these say the list goes on; anything else, that it was never closed. */
const AFTER_BARE_NAME: ReadonlySet<Next> = new Set(['rightBracket', 'comma']);
/** Tokens that cannot be in a list: where one shows up, the list was never closed. */
const NOT_IN_LIST: ReadonlySet<Next> = new Set([
  'end', 'leftBrace', 'rightBrace', 'strict', 'graph', 'digraph', 'subgraph', 'node', 'edge', ...EDGE_OPERATOR,
]);
const LIST_SEPARATOR: ReadonlySet<Next> = new Set(['comma', 'semicolon']);

const endsJunkInBody = (next: Next): boolean =>
  STATEMENT_START.has(next) || next === 'semicolon' || next === 'rightBrace';
const endsJunkInList = (next: Next): boolean =>
  ID_START.has(next) || next === 'rightBracket' || LIST_SEPARATOR.has(next) || NOT_IN_LIST.has(next);

class Parser {
  private readonly builder: TreeBuilder;
  private depth = 0;

  constructor(text: string) {
    this.builder = new TreeBuilder(text, tokenize(text));
  }

  /** file : graph? trailing. A text of white space and comments is a valid, empty file. */
  file(): TreeNode {
    const { builder } = this;
    builder.openNode('file');
    if (builder.look() !== 'end' && !GRAPH_START.has(builder.look())) {
      builder.skip(MESSAGES.graphExpected, (next) => GRAPH_START.has(next));
    }
    if (GRAPH_START.has(builder.look())) this.graph();
    this.trailing();
    return builder.finish();
  }

  /** What follows the graph. Graphviz reads one graph and stops, so nothing here is an error. */
  private trailing(): void {
    const { builder } = this;
    if (builder.look() === 'end') return;
    builder.openNode('trailing');
    while (builder.look() !== 'end') builder.take(true);
    builder.closeNode();
  }

  /** graph : 'strict'? ('graph' | 'digraph') id? body */
  private graph(): void {
    const { builder } = this;
    builder.openNode('graph');
    if (builder.look() === 'strict') builder.take();
    if (builder.look() === 'graph' || builder.look() === 'digraph') builder.take();
    else builder.missing(MESSAGES.graphKeywordExpected);
    if (ID_START.has(builder.look())) this.id();
    if (builder.look() !== 'leftBrace' && builder.look() !== 'end') {
      builder.skip(MESSAGES.leftBraceExpected, (next) => next === 'leftBrace');
    }
    this.body();
    builder.closeNode();
  }

  /** body : '{' (statement ';'?)* '}' */
  private body(): void {
    const { builder } = this;
    if (builder.look() !== 'leftBrace') return builder.missing(MESSAGES.leftBraceExpected);
    builder.openNode('body');
    builder.take();
    if (this.depth >= MAX_NESTING) this.unparsed();
    else {
      this.depth++;
      this.statements();
      this.depth--;
    }
    if (builder.look() === 'rightBrace') builder.take();
    else builder.missing(MESSAGES.rightBraceExpected);
    builder.closeNode();
  }

  /**
   * The inside of a body that is nested too deep to parse: its tokens up to the closing brace, as they are.
   * Nothing in it is reported, since Graphviz may well accept it.
   */
  private unparsed(): void {
    const { builder } = this;
    for (let open = 0; builder.look() !== 'end'; builder.take(true)) {
      if (builder.look() === 'leftBrace') open++;
      else if (builder.look() === 'rightBrace' && open-- === 0) return;
    }
  }

  private statements(): void {
    const { builder } = this;
    while (builder.look() !== 'rightBrace' && builder.look() !== 'end') {
      if (STATEMENT_START.has(builder.look())) this.statement();
      else builder.skip(MESSAGES.statementExpected, endsJunkInBody);
      if (builder.look() === 'semicolon') builder.take();
    }
  }

  /** statement : attributeStatement | attribute | compound */
  private statement(): void {
    if (ATTRIBUTE_KEYWORD.has(this.builder.look())) this.attributeStatement();
    else if (this.attributeAhead()) this.attribute();
    else this.compound();
  }

  /** How many tokens the id at the next token has: one, or strings joined by `+`. */
  private idLength(): number {
    const { builder } = this;
    if (!STRING.has(builder.look())) return 1;
    let length = 1;
    while (builder.look(length) === 'plus' && STRING.has(builder.look(length + 1))) length += 2;
    return length;
  }

  /** True when the next tokens are an id and `=`. */
  private attributeAhead(): boolean {
    return ID_START.has(this.builder.look()) && this.builder.look(this.idLength()) === 'equals';
  }

  /** attributeStatement : ('graph' | 'node' | 'edge') (id '=')? attributeList+ */
  private attributeStatement(): void {
    const { builder } = this;
    builder.openNode('attributeStatement');
    builder.take();
    if (this.attributeAhead()) {
      // A macro name, `graph name = [...]`. Graphviz accepts it and warns that it does nothing.
      this.id();
      builder.take();
    }
    if (builder.look() !== 'leftBracket') builder.missing(MESSAGES.listExpected);
    this.attributeLists();
    builder.closeNode();
  }

  private attributeLists(): void {
    while (this.builder.look() === 'leftBracket') this.attributeList();
  }

  /** attributeList : '[' (attribute (';' | ',')?)* ']' */
  private attributeList(): void {
    const { builder } = this;
    builder.openNode('attributeList');
    builder.take();
    while (this.listItem()) {
      if (LIST_SEPARATOR.has(builder.look())) builder.take();
    }
    builder.closeNode();
  }

  /** One item of a list. False when the list is over: closed, or given up as never closed. */
  private listItem(): boolean {
    const { builder } = this;
    const next = builder.look();
    if (next === 'rightBracket') {
      builder.take();
      return false;
    }
    if (ID_START.has(next)) return this.listAttribute();
    if (NOT_IN_LIST.has(next)) {
      builder.missing(MESSAGES.rightBracketExpected);
      return false;
    }
    builder.skip(MESSAGES.attributeExpected, endsJunkInList);
    return true;
  }

  /**
   * An attribute in a list. A name without `=` is an attribute without a value when the list goes on after
   * it; otherwise it is the start of the next statement, and the list was never closed.
   */
  private listAttribute(): boolean {
    const { builder } = this;
    if (this.attributeAhead()) {
      this.attribute();
      return true;
    }
    if (!AFTER_BARE_NAME.has(builder.look(this.idLength()))) {
      builder.missing(MESSAGES.rightBracketExpected);
      return false;
    }
    builder.openNode('attribute');
    this.id();
    builder.missing(MESSAGES.equalsExpected);
    builder.closeNode();
    return true;
  }

  /** attribute : id '=' id. The caller has seen the id and the `=`. */
  private attribute(): void {
    const { builder } = this;
    builder.openNode('attribute');
    this.id();
    builder.take();
    if (ID_START.has(builder.look())) this.id();
    else builder.missing(MESSAGES.valueExpected);
    builder.closeNode();
  }

  /** compound : simple (edgeop simple)* attributeList* */
  private compound(): void {
    const { builder } = this;
    builder.openNode('nodeStatement');
    const kind = this.operands();
    this.attributeLists();
    builder.closeNode(kind);
  }

  /** The nodes and subgraphs of a statement and the edge operators between them; the kind of statement. */
  private operands(): NodeKind {
    const { builder } = this;
    const alone: NodeKind = this.simple() ? 'subgraphStatement' : 'nodeStatement';
    if (!EDGE_OPERATOR.has(builder.look())) return alone;
    while (EDGE_OPERATOR.has(builder.look())) {
      builder.take();
      // After a missing operand the chain goes on if another operator follows: `a -> -> b` is one error.
      if (SIMPLE_START.has(builder.look())) this.simple();
      else builder.missing(MESSAGES.operandExpected);
    }
    return 'edgeStatement';
  }

  /** simple : subgraph | nodeId (',' nodeId)*. True for a subgraph. */
  private simple(): boolean {
    const { builder } = this;
    if (!ID_START.has(builder.look())) {
      this.subgraph();
      return true;
    }
    this.nodeId();
    while (builder.look() === 'comma') {
      builder.take();
      if (!ID_START.has(builder.look())) {
        builder.missing(MESSAGES.nodeExpected);
        break;
      }
      this.nodeId();
    }
    return false;
  }

  /** subgraph : ('subgraph' id?)? body */
  private subgraph(): void {
    const { builder } = this;
    builder.openNode('subgraph');
    if (builder.look() === 'subgraph') {
      builder.take();
      if (ID_START.has(builder.look())) this.id();
    }
    this.body();
    builder.closeNode();
  }

  /** nodeId : id (':' id (':' id)?)? */
  private nodeId(): void {
    const { builder } = this;
    builder.openNode('nodeId');
    this.id();
    for (let part = 0; part < 2 && builder.look() === 'colon'; part++) {
      builder.take();
      if (!ID_START.has(builder.look())) {
        builder.missing(MESSAGES.portExpected);
        break;
      }
      this.id();
    }
    builder.closeNode();
  }

  /** id : identifier | numeral | string ('+' string)* */
  private id(): void {
    const { builder } = this;
    builder.openNode('id');
    const joins = STRING.has(builder.look());
    builder.take();
    while (joins && builder.look() === 'plus') {
      builder.take();
      if (!STRING.has(builder.look())) {
        builder.missing(MESSAGES.stringExpected);
        break;
      }
      builder.take();
    }
    builder.closeNode();
  }

  errors(): ParseError[] {
    return [...this.builder.errors].sort((a, b) => a.start - b.start);
  }
}

/** The tree of `text` and its syntax errors. Never throws, whatever the text. */
export function parse(text: string): ParseResult {
  const parser = new Parser(text);
  const root = parser.file();
  return { root, errors: parser.errors() };
}
