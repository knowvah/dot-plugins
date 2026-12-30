/**
 * What an editor shows on hover over an attribute's name: the facts of the table, and the link to
 * dot-engine's documentation in the editor's language. Each editor formats the facts itself.
 */
import type { DotModel } from './model.js';
import { attribute, table, type AttributeInfo } from './table.js';

/** The facts of an attribute, as the table has them. `url` is the English page; see `docsUrl`. */
export type HoverFacts = Pick<
  AttributeInfo,
  'name' | 'appliesTo' | 'values' | 'type' | 'default' | 'engines' | 'status' | 'note' | 'url'
>;

export interface Hover {
  /** The range of the attribute's name, with its quotes when it has them. */
  readonly start: number;
  readonly end: number;
  readonly facts: HoverFacts;
}

function factsOf(info: AttributeInfo): HoverFacts {
  const { name, appliesTo, values, type, default: initial, engines, status, note, url } = info;
  return { name, appliesTo, values, type, default: initial, engines, status, note, url };
}

/**
 * The facts of the attribute whose name is at `offset`, or null: for an attribute the table does not know,
 * and anywhere else. A cursor right before or right after the name is on it.
 */
export function hoverAt(model: DotModel, offset: number): Hover | null {
  const site = model.sites.find(({ nameStart, nameEnd }) => nameStart <= offset && offset <= nameEnd);
  const info = site === undefined ? undefined : attribute(site.name);
  if (site === undefined || info === undefined) return null;
  return { start: site.nameStart, end: site.nameEnd, facts: factsOf(info) };
}

const DOCS_PATH = '/docs/';
const SUBTAG_SEPARATOR = '-';

/** The entry of `locales` for a language tag, letter case ignored: the whole tag, else its language alone. */
function localeFor(language: string, locales: readonly string[]): string | undefined {
  const tag = language.toLowerCase().replaceAll('_', SUBTAG_SEPARATOR);
  const [primary] = tag.split(SUBTAG_SEPARATOR);
  const find = (wanted: string | undefined): string | undefined =>
    locales.find((locale) => locale.toLowerCase() === wanted);
  return find(tag) ?? find(primary);
}

/**
 * The documentation link for an editor whose display language is `language` (`es`, `es-MX`, `pt_BR`): `url`
 * with the locale in front of `/docs/` when dot-engine's documentation has that language, else `url`, the
 * English page. `locales` are the languages the documentation has besides English.
 */
export function docsUrl(url: string, language: string, locales: readonly string[] = table.docsLocales): string {
  const locale = localeFor(language, locales);
  return locale === undefined ? url : url.replace(DOCS_PATH, `/${locale}${DOCS_PATH}`);
}
