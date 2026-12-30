import { describe, expect, it } from 'vitest';
import { attribute, table } from './table.js';

/** The commit of dot-engine the committed table was generated from (decision D4). */
const PINNED_ENGINE_COMMIT = 'b64c891572fdf86d4daef6de69d13715a1d710ee';
/** The languages, besides English, that have every docs page at the pinned commit. */
const DOCS_LOCALES = [
  'cs', 'da', 'de', 'es', 'et', 'fi', 'fr', 'hu', 'is', 'it', 'ja', 'ko',
  'nl', 'no', 'pl', 'pt-br', 'ro', 'ru', 'sk', 'sv', 'tr', 'zh-cn', 'zh-tw',
];
const PLACES = ['graph', 'cluster', 'subgraph', 'node', 'edge'];
const STATUSES = ['works', 'partial', 'ignored', 'throws', 'removed'];

describe('the committed table', () => {
  it('says where it comes from and under which licence', () => {
    expect(table.license).toBe('EPL-2.0');
    expect(table.source.engineRepo).toBe('knowvah/dot-engine');
    expect(table.source.engineCommit).toBe(PINNED_ENGINE_COMMIT);
    expect(table.source.graphvizTag).toMatch(/^\d+\.\d+\.\d+$/);
  });

  it('has every attribute, shape and engine of the catalogue', () => {
    expect(table.attributes).toHaveLength(187);
    expect(table.shapes).toHaveLength(63);
    expect(table.engines).toHaveLength(11);
    expect(table.styles).toHaveLength(15);
  });

  it('has the colours of both schemes', () => {
    expect(Object.keys(table.colors.x11)).toHaveLength(679);
    expect(Object.keys(table.colors.svg)).toHaveLength(147);
    expect(table.colors.x11.aliceblue).toEqual([240, 248, 255, 255]);
    expect(table.colors.x11.transparent?.[3]).toBe(0);
    expect(table.colors.svg.green).toEqual([0, 128, 0, 255]);
    expect(table.colors.x11.green).toEqual([0, 255, 0, 255]);
  });

  it('lists the arrow shapes without the modifiers', () => {
    expect(table.arrows).toEqual([
      'box', 'crow', 'curve', 'diamond', 'dot', 'empty', 'icurve', 'inv', 'invempty', 'none', 'normal', 'open',
      'tee', 'vee',
    ]);
  });

  it('has the ten compass points', () => {
    expect(table.compass).toEqual(['n', 'ne', 'e', 'se', 's', 'sw', 'w', 'nw', 'c', '_']);
  });

  it('is sorted by name, in code unit order', () => {
    const names = table.attributes.map(({ name }) => name);

    expect(names).toEqual([...names].sort((a, b) => (a < b ? -1 : 1)));
    expect(names[0]).toBe('Damping');
  });

  it('gives every attribute a place, a known status and a link to its page', () => {
    for (const info of table.attributes) {
      expect(info.appliesTo.length, info.name).toBeGreaterThan(0);
      expect(PLACES, info.name).toEqual(expect.arrayContaining([...info.appliesTo]));
      expect(STATUSES, info.name).toContain(info.status);
      expect(info.url, info.name).toMatch(/^https:\/\/dot-engine\.knowvah\.com\/docs\/[\w-]+#[a-z0-9_-]+$/);
    }
  });

  it('gives every attribute of type bool the values true and false', () => {
    const bools = table.attributes.filter(({ type }) => type === 'bool');

    expect(bools).toHaveLength(22);
    expect(bools.every(({ values }) => values?.join() === 'true,false')).toBe(true);
  });

  it('names only locales in which the docs exist, as lower-case prefixes', () => {
    expect(table.docsLocales.every((locale) => /^[a-z]{2}(-[a-z]{2})?$/.test(locale))).toBe(true);
    expect(table.docsLocales).toEqual(DOCS_LOCALES);
  });
});

describe('attribute', () => {
  it('finds rankdir with its type\'s values', () => {
    expect(attribute('rankdir')).toEqual({
      name: 'rankdir',
      appliesTo: ['graph'],
      engines: ['dot'],
      type: 'rankdir',
      values: ['TB', 'LR', 'BT', 'RL'],
      default: 'TB',
      minimum: null,
      status: 'works',
      note: null,
      url: 'https://dot-engine.knowvah.com/docs/direction#rankdir',
    });
  });

  it('matches the exact name only', () => {
    expect(attribute('Rankdir')).toBeUndefined();
    expect(attribute('K')?.engines).toEqual(['fdp', 'sfdp']);
    expect(attribute('k')).toBeUndefined();
  });

  it('does not find names that every object has', () => {
    expect(attribute('constructor')).toBeUndefined();
    expect(attribute('')).toBeUndefined();
  });
});
