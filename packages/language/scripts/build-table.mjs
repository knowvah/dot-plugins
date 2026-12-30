// SPDX-License-Identifier: MIT
// Builds the attribute table both editors read, from dot-engine's feature catalogue and Graphviz's two files
// of colour names. Pure: text and objects in, the table out. `generate-table.mjs` fetches and writes.

/** Where dot-engine documents a feature: `<DOCS_BASE_URL><topic>#<anchor>`. */
export const DOCS_BASE_URL = 'https://dot-engine.knowvah.com/docs/';

/** The catalogue is EPL-2.0, and so is the table made from it. */
export const TABLE_LICENSE = 'EPL-2.0';

/** The catalogue files the table is built from, `<kind>.json` each. */
export const CATALOGUE_KINDS = Object.freeze(['attribute', 'type', 'shape', 'arrow', 'style', 'color', 'engine']);

/** The compass points of a port. Not in the catalogue as a list. */
export const COMPASS = Object.freeze(['n', 'ne', 'e', 'se', 's', 'sw', 'w', 'nw', 'c', '_']);

/**
 * Arrow entries of the catalogue that are not a value on their own: the five modifiers, which do nothing without
 * a shape after them, and the entry for several shapes in a row.
 */
export const NOT_ARROW_VALUES = Object.freeze(['e', 'half', 'l', 'o', 'r', 'multiple']);

const PLACES = ['graph', 'cluster', 'subgraph', 'node', 'edge'];
const STATUSES = ['works', 'partial', 'ignored', 'throws', 'removed'];
const TYPE_PREFIX = 'type:';
const BOOL = 'bool';
const BOOL_VALUES = Object.freeze(['true', 'false']);
const COLOR_LINE = /^(\S+) (\d+) (\d+) (\d+) (\d+)$/;
const MAX_CHANNEL = 255;

const byCodeUnit = (a, b) => (a < b ? -1 : a > b ? 1 : 0);
const isTextList = (value) => Array.isArray(value) && value.every((item) => typeof item === 'string');
const textOrNull = (value) => (value === null || typeof value === 'string' ? null : 'is not a string or null');

function placesProblem(value) {
  if (!Array.isArray(value)) return 'is not a list';
  if (value.length === 0) return 'is empty';
  const bad = value.find((item) => !PLACES.includes(item));
  return bad === undefined ? null : `has ${JSON.stringify(bad)}`;
}

/** What is wrong with a field's value, or null. One entry per field the generator reads. */
const FIELD_CHECKS = {
  appliesTo: placesProblem,
  engines: (value) => (value === 'all' || isTextList(value) ? null : 'is neither "all" nor a list'),
  type: textOrNull,
  default: textOrNull,
  minimum: textOrNull,
  values: (value) => (value === null || isTextList(value) ? null : 'is neither null nor a list'),
  status: (value) => (STATUSES.includes(value) ? null : `"${value}" is not one of ${STATUSES.join(', ')}`),
  statusNote: textOrNull,
  topic: (value) => (value === null ? 'is null, so it has no link' : textOrNull(value)),
};

function checkFields(entry) {
  for (const [field, check] of Object.entries(FIELD_CHECKS)) {
    const problem = field in entry ? check(entry[field]) : 'is missing';
    if (problem !== null) throw new Error(`${entry.id}: ${field} ${problem}`);
  }
}

/** The anchor of a name on its page, as dot-engine's site builds it. */
function anchorOf(name) {
  return name.toLowerCase().replace(/[^a-z0-9_]+/g, '-');
}

/** The type's name without its prefix, and the values a catalogue type lists. */
function resolveType(entry, types) {
  if (entry.type === null || !entry.type.startsWith(TYPE_PREFIX)) return { name: entry.type, values: null };
  const found = types.get(entry.type);
  if (found === undefined) throw new Error(`${entry.id}: type "${entry.type}" is not in the catalogue`);
  return { name: found.name, values: found.values ?? null };
}

function attributeOf(entry, types) {
  checkFields(entry);
  const type = resolveType(entry, types);
  const values = type.name === BOOL ? BOOL_VALUES : (entry.values ?? type.values);
  return {
    name: entry.name,
    appliesTo: [...entry.appliesTo],
    engines: entry.engines === 'all' ? 'all' : [...entry.engines],
    type: type.name,
    values: values === null ? null : [...values],
    default: entry.default,
    minimum: entry.minimum,
    status: entry.status,
    note: entry.statusNote,
    url: `${DOCS_BASE_URL}${entry.topic}#${anchorOf(entry.name)}`,
  };
}

/** Graphviz writes the SVG names with their scheme, `/svg/red`; the table has the bare name. */
function withoutScheme(label, name) {
  const prefix = `/${label}/`;
  return name.startsWith(prefix) ? name.slice(prefix.length) : name;
}

function parseColorLine(label, line, number) {
  const match = COLOR_LINE.exec(line.replace(/\s+/g, ' '));
  const channels = match === null ? [] : match.slice(2).map(Number);
  if (match === null || channels.some((channel) => channel > MAX_CHANNEL)) {
    throw new Error(`${label} line ${number}: expected "name r g b a", found "${line}"`);
  }
  return [withoutScheme(label, match[1]), channels];
}

/** The colours of one Graphviz file: lines of `name r g b a`, `#` starts a comment. */
function parseColors(label, text) {
  const colors = new Map();
  text.split('\n').forEach((raw, index) => {
    const line = raw.split('#')[0].trim();
    if (line === '') return;
    const [name, rgba] = parseColorLine(label, line, index + 1);
    if (colors.has(name)) throw new Error(`${label} line ${index + 1}: "${name}" is listed twice`);
    colors.set(name, rgba);
  });
  return colors;
}

function requireSameNames(label, listed, colors) {
  const known = new Set(listed);
  const missing = listed.filter((name) => !colors.has(name));
  const extra = [...colors.keys()].filter((name) => !known.has(name));
  if (missing.length > 0) {
    throw new Error(`${label}: the catalogue has names the colour file lacks: ${missing.join(', ')}`);
  }
  if (extra.length > 0) {
    throw new Error(`${label}: the colour file has names the catalogue lacks: ${extra.join(', ')}`);
  }
}

/** The colours of one scheme, by name, after checking the file against the catalogue's list of names. */
function colorsOf(label, text, colorEntries) {
  const listed = colorEntries.find((entry) => entry.name === label && Array.isArray(entry.values));
  if (listed === undefined) throw new Error(`color:${label}: the catalogue has no such entry with values`);
  const colors = parseColors(label, text);
  requireSameNames(label, listed.values, colors);
  return Object.fromEntries([...colors].sort(([a], [b]) => byCodeUnit(a, b)));
}

/** A translated page of the docs in dot-engine's repository: `docs-site/<locale>/docs/<topic>.md`. */
const TRANSLATED_PAGE = /^docs-site\/([a-z-]+)\/docs\/([\w-]+)\.md$/;

/**
 * The locales in which every page the table links to exists, sorted. A link in such a locale is the English
 * `url` with `/<locale>` in front of `/docs/`; a locale that lacks one page is left out, so no link is dead.
 */
function docsLocalesOf(attributes, sitePaths) {
  const topics = new Set(attributes.map(({ url }) => url.slice(DOCS_BASE_URL.length).split('#')[0]));
  const pages = new Map();
  for (const path of sitePaths) {
    const [, locale, topic] = TRANSLATED_PAGE.exec(path) ?? [];
    if (locale === undefined) continue;
    pages.set(locale, (pages.get(locale) ?? new Set()).add(topic));
  }
  return [...pages]
    .filter(([, translated]) => [...topics].every((topic) => translated.has(topic)))
    .map(([locale]) => locale)
    .sort(byCodeUnit);
}

const namesOf = (entries) => entries.map((entry) => entry.name).sort(byCodeUnit);

function requireKinds(catalogue) {
  for (const kind of CATALOGUE_KINDS) {
    if (!Array.isArray(catalogue[kind])) throw new Error(`The catalogue has no "${kind}" entries`);
  }
}

/**
 * The table of `data/dot-table.json`. Throws, naming the entry, when the catalogue lacks something the table
 * needs or the colour files do not have the catalogue's names.
 *
 * @param {object} input
 * @param {Record<string, any[]>} input.catalogue the entries of each kind in `CATALOGUE_KINDS`
 * @param {string} input.x11Text Graphviz's `lib/common/color_names`
 * @param {string} input.svgText Graphviz's `lib/common/svgcolor_names`
 * @param {{ engineRepo: string, engineCommit: string, graphvizTag: string }} input.source
 * @param {string[]} input.sitePaths the paths of the files in dot-engine's repository, to find the translated docs
 */
export function buildTable({ catalogue, x11Text, svgText, source, sitePaths }) {
  requireKinds(catalogue);
  const types = new Map(catalogue.type.map((entry) => [entry.id, entry]));
  const attributes = catalogue.attribute
    .map((entry) => attributeOf(entry, types))
    .sort((a, b) => byCodeUnit(a.name, b.name));
  return {
    license: TABLE_LICENSE,
    source: { ...source },
    docsLocales: docsLocalesOf(attributes, sitePaths),
    attributes,
    shapes: namesOf(catalogue.shape),
    arrows: namesOf(catalogue.arrow).filter((name) => !NOT_ARROW_VALUES.includes(name)),
    styles: namesOf(catalogue.style),
    engines: namesOf(catalogue.engine),
    compass: [...COMPASS],
    colors: {
      x11: colorsOf('x11', x11Text, catalogue.color),
      svg: colorsOf('svg', svgText, catalogue.color),
    },
  };
}

function colorBlock(scheme, colors) {
  const lines = Object.entries(colors).map(([name, rgba]) => `      ${JSON.stringify(name)}: [${rgba.join(', ')}]`);
  return `    "${scheme}": {\n${lines.join(',\n')}\n    }`;
}

/**
 * The table as the text of `dot-table.json`: one attribute and one colour per line, so that a regenerated table
 * shows what changed. The same table always gives the same bytes.
 *
 * @param {ReturnType<typeof buildTable>} table
 */
export function tableText(table) {
  const lists = ['shapes', 'arrows', 'styles', 'engines', 'compass'];
  return [
    '{',
    `  "license": ${JSON.stringify(table.license)},`,
    `  "source": ${JSON.stringify(table.source)},`,
    `  "docsLocales": ${JSON.stringify(table.docsLocales)},`,
    '  "attributes": [',
    table.attributes.map((attribute) => `    ${JSON.stringify(attribute)}`).join(',\n'),
    '  ],',
    ...lists.map((key) => `  "${key}": ${JSON.stringify(table[key])},`),
    '  "colors": {',
    `${colorBlock('x11', table.colors.x11)},`,
    colorBlock('svg', table.colors.svg),
    '  }',
    '}',
    '',
  ].join('\n');
}
