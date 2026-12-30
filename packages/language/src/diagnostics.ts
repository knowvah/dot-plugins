/**
 * The problems in a DOT text: the parser's syntax errors and five checks of our own, each with a level, an
 * exact range, a message both editors share, and for some a fix. A fix is data; the editor applies it.
 */
import raw from '../data/messages.json';
import { colorForm, colorItems } from './color-forms.js';
import { nearest } from './distance.js';
import { message, type Level, type MessageId } from './messages.js';
import type { AttributeSite, DotModel, EdgeOperator } from './model.js';
import { attribute, table, type AttributeInfo, type Place } from './table.js';

export const DIAGNOSTIC_CODES = [
  'syntax',
  'edge-operator',
  'unknown-attribute',
  'misplaced-attribute',
  'invalid-value',
  'invalid-color',
] as const;

export type DiagnosticCode = (typeof DIAGNOSTIC_CODES)[number];

/** Replace the text from `start` to `end` with `text`. */
export interface Fix {
  readonly title: string;
  readonly start: number;
  readonly end: number;
  readonly text: string;
}

export interface Diagnostic {
  readonly code: DiagnosticCode;
  readonly level: Level;
  readonly start: number;
  readonly end: number;
  readonly message: string;
  readonly fix?: Fix;
}

export interface DiagnoseOptions {
  /** Report attributes the table does not know. Default true. */
  readonly unknownAttributes?: boolean;
}

interface Range {
  readonly start: number;
  readonly end: number;
}

const SYNTAX_CODE: DiagnosticCode = 'syntax';
const SYNTAX_LEVEL: Level = 'error';
const FINDINGS: Readonly<Record<string, { code?: string; level?: string; text: string }>> = raw;

/** `{1}` of the message for a misplaced attribute. */
const PLACE_WORDS: Readonly<Record<Place, string>> = {
  graph: 'a graph',
  cluster: 'a cluster',
  subgraph: 'a subgraph',
  node: 'a node',
  edge: 'an edge',
};

/** An attribute fits a place when it applies to one of these. */
const FITTING: Readonly<Record<Place, readonly Place[]>> = {
  graph: ['graph'],
  cluster: ['cluster', 'subgraph'],
  subgraph: ['graph', 'cluster', 'subgraph'],
  node: ['node'],
  edge: ['edge'],
};

const SHAPE_ATTRIBUTE = 'shape';
const COLORSCHEME_ATTRIBUTE = 'colorscheme';
const COLOR_TYPES: ReadonlySet<string | null> = new Set(['color', 'colorList']);
const TRUE_VALUE = 'true';
const FALSE_VALUE = 'false';
/** What Graphviz reads as a boolean besides `true` and `false`. */
const BOOLEAN_WORDS: ReadonlySet<string> = new Set(['yes', 'no']);
const INTEGER = /^[+-]?\d+$/;
const LIST_JOINER = ', ';

function finding(id: MessageId, { start, end }: Range, args: string[], fix?: Fix): Diagnostic {
  const { code, level } = FINDINGS[id] as { code: DiagnosticCode; level: Level };
  const found = { code, level, start, end, message: message(id, ...args) };
  return fix === undefined ? found : { ...found, fix };
}

function replacement({ start, end }: Range, text: string): Fix {
  return { title: message('fix.replace', text), start, end, text };
}

function syntaxErrors({ errors }: DotModel): Diagnostic[] {
  return errors.map(({ start, end, message: text }) => ({
    code: SYNTAX_CODE,
    level: SYNTAX_LEVEL,
    start,
    end,
    message: text,
  }));
}

/** `--` in a digraph and `->` in a graph. A text without `graph` or `digraph` has no wrong operator. */
function edgeOperators({ kind, edgeOps }: DotModel): Diagnostic[] {
  if (kind === null) return [];
  const wanted: EdgeOperator['op'] = kind === 'digraph' ? '->' : '--';
  const id: MessageId = kind === 'digraph' ? 'edge-operator.directed' : 'edge-operator.undirected';
  return edgeOps.filter(({ op }) => op !== wanted).map((op) => finding(id, op, [], replacement(op, wanted)));
}

const nameRange = ({ nameStart, nameEnd }: AttributeSite): Range => ({ start: nameStart, end: nameEnd });

/** The range of a value that is there. */
const valueRange = ({ valueStart, valueEnd }: AttributeSite): Range => ({
  start: valueStart as number,
  end: valueEnd as number,
});

/** True when an attribute that applies to `appliesTo` can be written at `place`. */
export function fitsPlace(place: Place, appliesTo: readonly Place[]): boolean {
  return FITTING[place].some((fitting) => appliesTo.includes(fitting));
}

function misplaced(site: AttributeSite, { appliesTo }: AttributeInfo): Diagnostic | null {
  if (fitsPlace(site.place, appliesTo)) return null;
  const args = [site.name, PLACE_WORDS[site.place], appliesTo.join(LIST_JOINER)];
  return finding('misplaced-attribute', nameRange(site), args);
}

/** The closed list of an attribute's values in lower case, or null when anything goes. */
function closedList({ name, values }: AttributeInfo): ReadonlySet<string> | null {
  const list = name === SHAPE_ATTRIBUTE ? table.shapes : values;
  return list === null ? null : new Set(list.map((value) => value.toLowerCase()));
}

const CLOSED_LISTS: ReadonlyMap<string, ReadonlySet<string> | null> = new Map(
  table.attributes.map((info) => [info.name, closedList(info)]),
);

/** A list with `true` and `false` is read by Graphviz's boolean rule, which also takes these. */
function isBooleanSpelling(list: ReadonlySet<string>, value: string): boolean {
  if (!list.has(TRUE_VALUE) || !list.has(FALSE_VALUE)) return false;
  return BOOLEAN_WORDS.has(value) || INTEGER.test(value);
}

function invalidValue(site: AttributeSite, value: string): Diagnostic | null {
  const list = CLOSED_LISTS.get(site.name);
  if (list === null || list === undefined) return null;
  const lower = value.toLowerCase();
  if (list.has(lower) || isBooleanSpelling(list, lower)) return null;
  return finding('invalid-value', valueRange(site), [value, site.name]);
}

/** One finding for a value, naming the first of its colours that is none. */
function invalidColor(site: AttributeSite, value: string): Diagnostic | null {
  const bad = colorItems(value).find(({ text }) => colorForm(text) === null);
  return bad === undefined ? null : finding('invalid-color', valueRange(site), [bad.text]);
}

/** The checks of one attribute. They share what is the same for every attribute of a text. */
class AttributeChecks {
  private readonly suggestions = new Map<string, string | null>();
  private readonly names = table.attributes.map(({ name }) => name);
  /** With a `colorscheme` anywhere, a colour may be a name of that scheme, which the table does not hold. */
  private readonly checkColors: boolean;

  constructor(
    { sites }: DotModel,
    private readonly unknownAttributes: boolean,
  ) {
    this.checkColors = !sites.some(({ name }) => name === COLORSCHEME_ATTRIBUTE);
  }

  of(site: AttributeSite): Diagnostic[] {
    const info = attribute(site.name);
    if (info === undefined) return this.unknownAttributes ? [this.unknown(site)] : [];
    return [misplaced(site, info), this.value(site, info)].filter((found) => found !== null);
  }

  private unknown(site: AttributeSite): Diagnostic {
    const range = nameRange(site);
    const suggestion = this.suggestion(site.name);
    const fix = suggestion === null ? undefined : replacement(range, suggestion);
    return finding('unknown-attribute', range, [site.name], fix);
  }

  private suggestion(name: string): string | null {
    let found = this.suggestions.get(name);
    if (found === undefined) {
      found = nearest(name, this.names);
      this.suggestions.set(name, found);
    }
    return found;
  }

  /** An empty value, an HTML-like value and a missing value are never checked. */
  private value(site: AttributeSite, { type }: AttributeInfo): Diagnostic | null {
    const { value } = site;
    if (value === null || value === '') return null;
    if (!COLOR_TYPES.has(type)) return invalidValue(site, value);
    return this.checkColors ? invalidColor(site, value) : null;
  }
}

/**
 * Every problem in `model`: the syntax errors, then the findings of the five checks, sorted by where they
 * start. Problems that start at the same place keep that order.
 */
export function diagnose(model: DotModel, options: DiagnoseOptions = {}): Diagnostic[] {
  const checks = new AttributeChecks(model, options.unknownAttributes ?? true);
  const found = [...syntaxErrors(model), ...edgeOperators(model), ...model.sites.flatMap((site) => checks.of(site))];
  return found.sort((a, b) => a.start - b.start);
}
