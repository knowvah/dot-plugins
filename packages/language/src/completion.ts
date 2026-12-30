/**
 * What can be typed at a cursor. The place is decided from the tokens before the cursor, never from a
 * finished tree: while someone types, the text is usually broken. The editors filter by the typed prefix
 * themselves, so the answer is the whole set for the place.
 */
import { fitsPlace } from './diagnostics.js';
import { idText, quoteIfNeeded } from './ids.js';
import { tokenize } from './lexer.js';
import { buildModel, isClusterName } from './model.js';
import { attribute, table, type AttributeInfo, type Place } from './table.js';
import { isTrivia, isUnterminated, KEYWORDS, type Token, type TokenType } from './token.js';

export const COMPLETION_KINDS = ['keyword', 'attribute', 'value', 'node', 'compass'] as const;

export type CompletionKind = (typeof COMPLETION_KINDS)[number];

export interface Completion {
  /** The text to insert. A node name comes with the quotes it needs. */
  readonly label: string;
  readonly kind: CompletionKind;
}

type Types = ReadonlySet<TokenType>;

const ID_TYPES: Types = new Set(['identifier', 'numeral', 'quotedString', 'htmlString']);
/** A token that is still being typed when the cursor stands right after it. */
const WORD_TYPES: Types = new Set([...KEYWORDS, 'identifier', 'numeral']);
/** A comment that runs to the end of its line: the cursor at its end is still in it. */
const LINE_COMMENTS: Types = new Set(['lineComment', 'hashComment']);
/** Nothing is offered with the cursor inside one of these. */
const SILENT_INSIDE: Types = new Set(['lineComment', 'hashComment', 'blockComment', 'htmlString']);
/** The cursor inside one of these does not change what the tokens before it say. */
const TRANSPARENT_INSIDE: Types = new Set([...WORD_TYPES, 'whitespace']);
const EDGE_OPERATORS: Types = new Set(['directedEdge', 'undirectedEdge']);
/** As in the parser: a list that meets one of these was never closed. */
const ENDS_LIST: Types = new Set([...KEYWORDS, 'leftBrace', 'rightBrace', ...EDGE_OPERATORS]);
/** After one of these a statement goes on with a node, a subgraph or a value. */
const BEFORE_OPERAND: Types = new Set([...EDGE_OPERATORS, 'colon', 'plus', 'equals']);
/** In a list, a name can follow one of these. */
const BEFORE_NAME_IN_LIST: Types = new Set(['leftBracket', 'comma', 'semicolon']);
/** In a body, something else than a new statement follows one of these. */
const NOT_BEFORE_STATEMENT: Types = new Set(['graph', 'node', 'edge', 'plus']);

const FILE_START_KEYWORDS = ['strict', 'graph', 'digraph'];
const AFTER_STRICT_KEYWORDS = ['graph', 'digraph'];
const STATEMENT_KEYWORDS = ['node', 'edge', 'graph', 'subgraph'];

const COLOR_NAMES = Object.keys(table.colors.x11);
/** The values of an attribute that come from a list of the table: by the attribute's name, then by its type. */
const VALUES_BY_NAME: ReadonlyMap<string, readonly string[]> = new Map([
  ['shape', table.shapes],
  ['style', table.styles],
  ['layout', table.engines],
]);
const VALUES_BY_TYPE: ReadonlyMap<string | null, readonly string[]> = new Map([
  ['arrowType', table.arrows],
  ['color', COLOR_NAMES],
  ['colorList', COLOR_NAMES],
]);

const labelled = (labels: readonly string[], kind: CompletionKind): Completion[] =>
  labels.map((label) => ({ label, kind }));

function valuesOf({ name, type, values }: AttributeInfo): readonly string[] {
  return VALUES_BY_NAME.get(name) ?? VALUES_BY_TYPE.get(type) ?? values ?? [];
}

function attributesFor(place: Place): Completion[] {
  const fitting = table.attributes.filter(({ appliesTo }) => fitsPlace(place, appliesTo));
  return labelled(fitting.map(({ name }) => name), 'attribute');
}

/** A body that is open at the cursor, and what its statement in progress holds so far. */
interface Frame {
  readonly place: Place;
  /** The first token of the statement, or null at its start. */
  first: TokenType | null;
  hasEdge: boolean;
  /** True where a node, a subgraph or a value must come next: at the start, after `->`, `:`, `+` and `=`. */
  expectsOperand: boolean;
  /** `keyword` right after `subgraph`, the name's text after its name; null elsewhere. */
  subgraph: { name: string | null } | null;
}

const newFrame = (place: Place): Frame => ({ place, first: null, hasEdge: false, expectsOperand: true, subgraph: null });

/**
 * Follows the significant tokens before the cursor: which bodies are open, whether a list is open, and what
 * the statement in progress is. It keeps no tree and never fails.
 */
class Scanner {
  readonly frames: Frame[] = [];
  /** The place of the open list, or null outside a list. Lists do not nest. */
  listPlace: Place | null = null;
  /** True once the graph's body was opened, also after it was closed again. */
  opened = false;

  constructor(private readonly text: string) {}

  feed(token: Token): void {
    if (this.listPlace !== null) {
      if (!ENDS_LIST.has(token.type)) {
        if (token.type === 'rightBracket') this.listPlace = null;
        return;
      }
      this.listPlace = null;
    }
    const frame = this.frames[this.frames.length - 1];
    if (frame !== undefined) this.inBody(frame, token);
    else if (token.type === 'leftBrace' && !this.opened) this.open('graph');
  }

  private open(place: Place): void {
    this.opened = true;
    this.frames.push(newFrame(place));
  }

  private inBody(frame: Frame, token: Token): void {
    const { type } = token;
    if (type === 'leftBrace') this.openSubgraph(frame);
    else if (type === 'rightBrace') this.frames.pop();
    else if (type === 'semicolon') Object.assign(frame, newFrame(frame.place));
    else if (type === 'leftBracket') this.listPlace = listPlaceOf(frame);
    else if (BEFORE_OPERAND.has(type)) this.operator(frame, type);
    else if (ID_TYPES.has(type)) this.id(frame, token);
    else if (WORD_TYPES.has(type)) this.keyword(frame, type);
  }

  private operator(frame: Frame, type: TokenType): void {
    if (EDGE_OPERATORS.has(type)) frame.hasEdge = true;
    frame.expectsOperand = true;
    frame.subgraph = null;
  }

  /** The start of a node or subgraph. Where none was expected, it starts the next statement. */
  private operand(frame: Frame, type: TokenType): void {
    if (!frame.expectsOperand) Object.assign(frame, newFrame(frame.place));
    frame.first ??= type;
    frame.expectsOperand = false;
    frame.subgraph = null;
  }

  private keyword(frame: Frame, type: TokenType): void {
    this.operand(frame, type);
    if (type === 'subgraph') frame.subgraph = { name: null };
  }

  private id(frame: Frame, token: Token): void {
    if (frame.subgraph?.name === null) frame.subgraph = { name: idText(this.text.slice(token.start, token.end)) };
    else this.operand(frame, token.type);
  }

  /** `subgraph name {` and `subgraph {` go on with the statement; a `{` alone is an operand like a node. */
  private openSubgraph(frame: Frame): void {
    const name = frame.subgraph?.name ?? null;
    if (frame.subgraph === null) this.operand(frame, 'leftBrace');
    frame.subgraph = null;
    this.open(name !== null && isClusterName(name) ? 'cluster' : 'subgraph');
  }
}

/** `graph [` belongs to the body, `node [` and `edge [` to nodes and edges, any other list to its statement. */
function listPlaceOf({ first, hasEdge, place }: Frame): Place {
  if (first === 'node' || first === 'edge') return first;
  if (first === 'graph') return place;
  return hasEdge ? 'edge' : 'node';
}

/** The significant tokens that end before the cursor, and the token the cursor is inside of, if any. */
interface Cursor {
  readonly before: Token[];
  readonly inside: Token | null;
}

/** True when the cursor at the very end of `token` is still in it. */
function isOpenAtEnd({ type, start, end }: Token, text: string): boolean {
  return WORD_TYPES.has(type) || LINE_COMMENTS.has(type) || isUnterminated(type, text.slice(start, end));
}

function cursorIn(text: string, offset: number): Cursor {
  const before: Token[] = [];
  for (const token of tokenize(text)) {
    if (token.start >= offset) break;
    if (offset < token.end || (offset === token.end && isOpenAtEnd(token, text))) return { before, inside: token };
    if (!isTrivia(token.type)) before.push(token);
  }
  return { before, inside: null };
}

/** Answers for one cursor. `before` holds the significant tokens that end before the cursor. */
class Completer {
  private readonly last: Token | undefined;
  private readonly secondLast: Token | undefined;

  constructor(
    private readonly text: string,
    private readonly offset: number,
    private readonly before: readonly Token[],
  ) {
    this.last = before[before.length - 1];
    this.secondLast = before[before.length - 2];
  }

  /** The values of the attribute whose name stands before the `=` that ends `before`. */
  values(): Completion[] {
    const name = this.secondLast;
    if (this.last?.type !== 'equals' || name === undefined || !ID_TYPES.has(name.type)) return [];
    const info = attribute(idText(this.text.slice(name.start, name.end)));
    return info === undefined ? [] : labelled(valuesOf(info), 'value');
  }

  complete(): Completion[] {
    const scanner = new Scanner(this.text);
    for (const token of this.before) scanner.feed(token);
    if (this.last?.type === 'equals') return this.values();
    if (scanner.listPlace !== null) return this.inList(scanner.listPlace);
    const frame = scanner.frames[scanner.frames.length - 1];
    return frame === undefined ? this.outside(scanner.opened) : this.inBody(frame);
  }

  /** Before the graph's body. After it, and between the graph's keyword and its body, nothing fits. */
  private outside(opened: boolean): Completion[] {
    if (opened || this.before.length > 1) return [];
    if (this.last === undefined) return labelled(FILE_START_KEYWORDS, 'keyword');
    return this.last.type === 'strict' ? labelled(AFTER_STRICT_KEYWORDS, 'keyword') : [];
  }

  /** A name can start a list, follow a separator, or follow a value with only white space between. */
  private inList(place: Place): Completion[] {
    const afterValue = this.secondLast?.type === 'equals';
    const last = this.last as Token;
    return BEFORE_NAME_IN_LIST.has(last.type) || afterValue ? attributesFor(place) : [];
  }

  private inBody(frame: Frame): Completion[] {
    const { type } = this.last as Token;
    if (EDGE_OPERATORS.has(type)) return this.nodes();
    if (type === 'colon') return labelled(table.compass, 'compass');
    if (frame.subgraph !== null || NOT_BEFORE_STATEMENT.has(type)) return [];
    return [...labelled(STATEMENT_KEYWORDS, 'keyword'), ...attributesFor(frame.place), ...this.nodes()];
  }

  /** The nodes of the text, each once, without the one that is being typed at the cursor. */
  private nodes(): Completion[] {
    const labels = new Set<string>();
    for (const { name, start, end, html } of buildModel(this.text).nodes) {
      const typing = start < this.offset && this.offset <= end;
      if (!typing) labels.add(html ? name : quoteIfNeeded(name));
    }
    return labelled([...labels], 'node');
  }
}

/**
 * What fits at `offset` in `text`: keywords, attribute names, values, node names or compass points. Empty
 * inside a comment, an HTML-like string, and a quoted string that is not the value of an attribute.
 */
export function completionsAt(text: string, offset: number): Completion[] {
  const { before, inside } = cursorIn(text, offset);
  const completer = new Completer(text, offset, before);
  if (inside === null || TRANSPARENT_INSIDE.has(inside.type)) return completer.complete();
  return inside.type === 'quotedString' ? completer.values() : [];
}
