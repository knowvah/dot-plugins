/**
 * Which lines of a DOT text fold: a `{ }` block, a `[ ]` list and a block comment, when they span more
 * than one line. Read from the tokens alone, so a text with syntax errors folds as far as its brackets pair
 * up, and so does what follows the graph.
 */
import type { DotModel } from './model.js';
import type { Token, TokenType } from './token.js';
import { tokensOf } from './tree.js';

/** The line of the opener and the line of the closer, 0-based. */
export type Fold = readonly [startLine: number, endLine: number];

const NEWLINE = '\n';
/** The closer of each opener. */
const CLOSERS: ReadonlyMap<TokenType, TokenType> = new Map([
  ['leftBrace', 'rightBrace'],
  ['leftBracket', 'rightBracket'],
]);
const CLOSER_TYPES: ReadonlySet<TokenType> = new Set(CLOSERS.values());

interface Opener {
  readonly closer: TokenType;
  readonly offset: number;
  readonly line: number;
}

/** A fold with the offset of its opener, which gives the order of the result. */
interface Found {
  readonly offset: number;
  readonly fold: Fold;
}

function newlinesIn(text: string, { start, end }: Token): number {
  let count = 0;
  for (let at = text.indexOf(NEWLINE, start); at >= 0 && at < end; at = text.indexOf(NEWLINE, at + 1)) count++;
  return count;
}

class Folder {
  private readonly open: Opener[] = [];
  private readonly found: Found[] = [];
  private line = 0;

  constructor(private readonly text: string) {}

  feed(token: Token): void {
    const closer = CLOSERS.get(token.type);
    if (closer !== undefined) this.open.push({ closer, offset: token.start, line: this.line });
    else if (CLOSER_TYPES.has(token.type)) this.close(token.type);
    const startLine = this.line;
    this.line += newlinesIn(this.text, token);
    if (token.type === 'blockComment') this.add(token.start, startLine, this.line);
  }

  /**
   * A closer ends the nearest opener of its kind; openers inside that one were never closed and fold
   * nothing. A closer without an opener is passed over.
   */
  private close(type: TokenType): void {
    let index = this.open.length - 1;
    while (index >= 0 && (this.open[index] as Opener).closer !== type) index--;
    if (index < 0) return;
    const { offset, line } = this.open[index] as Opener;
    this.open.length = index;
    this.add(offset, line, this.line);
  }

  private add(offset: number, startLine: number, endLine: number): void {
    if (endLine > startLine) this.found.push({ offset, fold: [startLine, endLine] });
  }

  /** The folds in the order of their openers. */
  result(): Fold[] {
    return this.found.sort((a, b) => a.offset - b.offset).map(({ fold }) => fold);
  }
}

/** The folds of `model`, in the order of the text. Lines end at `\n`. */
export function folds(model: DotModel): Fold[] {
  const folder = new Folder(model.text);
  for (const token of tokensOf(model.tree)) folder.feed(token);
  return folder.result();
}
