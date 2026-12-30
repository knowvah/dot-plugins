/**
 * What DOT knows: every attribute with where it applies and what it accepts, and the names of shapes, arrows,
 * styles, engines, compass points and colours. The data is `data/dot-table.json`, generated from dot-engine's
 * feature catalogue by `scripts/generate-table.mjs`; the JetBrains plugin reads the same file.
 */
import raw from '../data/dot-table.json';

/** Where an attribute can be written. */
export type Place = 'graph' | 'cluster' | 'subgraph' | 'node' | 'edge';

/** What dot-engine does with an attribute, measured against Graphviz. */
export type AttributeStatus = 'works' | 'partial' | 'ignored' | 'throws' | 'removed';

/** Red, green, blue and alpha, each 0 to 255. */
export type Rgba = readonly [number, number, number, number];

export interface AttributeInfo {
  readonly name: string;
  readonly appliesTo: readonly Place[];
  /** The layout engines that read it. */
  readonly engines: readonly string[] | 'all';
  /** The catalogue's type name, or `string`, `int`, `double`. */
  readonly type: string | null;
  /** The closed list of values, when there is one. */
  readonly values: readonly string[] | null;
  readonly default: string | null;
  readonly minimum: string | null;
  readonly status: AttributeStatus;
  /** dot-engine's note on the status. */
  readonly note: string | null;
  /** The attribute's entry in dot-engine's documentation, in English. */
  readonly url: string;
}

export interface DotTable {
  readonly license: string;
  readonly source: { readonly engineRepo: string; readonly engineCommit: string; readonly graphvizTag: string };
  /** The locales, besides English, in which dot-engine's documentation has every page the table links to. */
  readonly docsLocales: readonly string[];
  /** Sorted by name. */
  readonly attributes: readonly AttributeInfo[];
  readonly shapes: readonly string[];
  readonly arrows: readonly string[];
  readonly styles: readonly string[];
  readonly engines: readonly string[];
  readonly compass: readonly string[];
  readonly colors: {
    readonly x11: Readonly<Record<string, Rgba>>;
    readonly svg: Readonly<Record<string, Rgba>>;
  };
}

/** The generated table. Its shape is checked where it is generated, not here. */
export const table = raw as unknown as DotTable;

const BY_NAME: ReadonlyMap<string, AttributeInfo> = new Map(table.attributes.map((info) => [info.name, info]));

/** The attribute with exactly this name; DOT attribute names are case-sensitive. */
export function attribute(name: string): AttributeInfo | undefined {
  return BY_NAME.get(name);
}
