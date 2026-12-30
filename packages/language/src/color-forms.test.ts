import { describe, expect, it } from 'vitest';
import { colorForm, colorItems } from './color-forms.js';

/** `[text, form]`: every form on https://dot-engine.knowvah.com/docs/colors, and near misses. */
const FORM_CASES: [text: string, form: string | null][] = [
  ['crimson', 'name'],
  ['Crimson', 'name'],
  ['GRAY50', 'name'],
  ['blue3', 'name'],
  ['transparent', 'name'],
  ['none', 'name'],
  ['invis', 'name'],
  ['#2e8b57', 'hex'],
  ['#FF8C00', 'hex'],
  ['#ff8c0080', 'hex'],
  ['#f80', 'hex'],
  ['0.6 0.9 0.8', 'hsv'],
  ['0.3,0.4,1', 'hsv'],
  ['.6, .5, .3', 'hsv'],
  ['0.6\t0.9\n0.8', 'hsv'],
  ['1 1 1 0.5', 'hsv'],
  ['1. 0 1e-1', 'hsv'],
  ['/svg/purple', 'scheme'],
  ['/x11/purple', 'scheme'],
  ['//3', 'scheme'],
  ['/blues9/3', 'scheme'],
  ['/', 'scheme'],
  ['notacolor', null],
  ['light blue', null],
  ['constructor', null],
  ['#12', null],
  ['#12345', null],
  ['#1234567', null],
  ['#ff8c00800', null],
  ['#gg0000', null],
  ['#', null],
  ['0.5 0.5', null],
  ['0.5 0.5 0.5 0.5 0.5', null],
  ['0.5 0.5 x', null],
  ['-0.5 0.5 0.5', null],
  ['3', null],
  ['', null],
];

describe('colorForm', () => {
  it.each(FORM_CASES)('reads %j as %j', (text, form) => {
    expect(colorForm(text)).toBe(form);
  });

  it('stays fast on a long run of digits', () => {
    const started = performance.now();
    expect(colorForm('1'.repeat(200_000))).toBeNull();
    expect(performance.now() - started).toBeLessThan(1_000);
  });
});

/** `[value, the items as "text@start-end"]` */
const ITEM_CASES: [value: string, items: string[]][] = [
  ['red', ['red@0-3']],
  ['red:blue', ['red@0-3', 'blue@4-8']],
  ['red;0.3:blue', ['red@0-3', 'blue@8-12']],
  ['red:blue;0.5', ['red@0-3', 'blue@4-8']],
  [' red : blue ', ['red@1-4', 'blue@7-11']],
  ['red:', ['red@0-3']],
  [':red::blue', ['red@1-4', 'blue@6-10']],
  ['0.6 0.9 0.8:#ff0000', ['0.6 0.9 0.8@0-11', '#ff0000@12-19']],
  ['/svg/red:/x11/blue', ['/svg/red@0-8', '/x11/blue@9-18']],
  [';0.5', []],
  ['', []],
  [' : ', []],
];

describe('colorItems', () => {
  it.each(ITEM_CASES)('splits %j into %j', (value, items) => {
    const found = colorItems(value);
    expect(found.map(({ text, start, end }) => `${text}@${start}-${end}`)).toEqual(items);
    for (const { text, start, end } of found) expect(value.slice(start, end)).toBe(text);
  });
});
