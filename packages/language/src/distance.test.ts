import { describe, expect, it } from 'vitest';
import { distance, MAX_DISTANCE, nearest } from './distance.js';

/** `[a, b, distance]` */
const DISTANCE_CASES: [a: string, b: string, expected: number][] = [
  ['', '', 0],
  ['color', 'color', 0],
  ['', 'abc', 3],
  ['abc', '', 3],
  ['colour', 'color', 1],
  ['colr', 'color', 1],
  ['lable', 'label', 1],
  ['widht', 'width', 1],
  ['widht', 'weight', 2],
  ['ab', 'ba', 1],
  ['abcd', 'badc', 2],
  ['ca', 'abc', 3],
  ['flaw', 'lawn', 2],
  ['kitten', 'sitting', 3],
  ['a', 'b', 1],
];

describe('distance', () => {
  it.each(DISTANCE_CASES)('between %j and %j is %i', (a, b, expected) => {
    expect(distance(a, b)).toBe(expected);
    expect(distance(b, a)).toBe(expected);
  });
});

/** `[name, candidates, nearest]` */
const NEAREST_CASES: [name: string, candidates: string[], expected: string | null][] = [
  ['colour', ['bgcolor', 'color', 'label'], 'color'],
  ['Color', ['bgcolor', 'color'], 'color'],
  ['url', ['URL', 'label'], 'URL'],
  ['lable', ['label', 'labelloc'], 'label'],
  ['widht', ['weight', 'width'], 'width'],
  ['ab', ['ac', 'ad'], 'ac'],
  ['ab', ['xyz', 'ad', 'ab1', 'ac'], 'ad'],
  ['abc', ['abd', 'abc'], 'abc'],
  ['abcdef', ['abc', 'abcdefghi'], null],
  ['kitten', ['sitting'], null],
  ['anything', [], null],
];

describe('nearest', () => {
  it('allows a distance of 2', () => {
    expect(MAX_DISTANCE).toBe(2);
  });

  it.each(NEAREST_CASES)('of %j among %j is %j', (name, candidates, expected) => {
    expect(nearest(name, candidates)).toBe(expected);
  });

  it('takes another limit', () => {
    expect(nearest('kitten', ['sitting'], 3)).toBe('sitting');
    expect(nearest('colour', ['color'], 0)).toBeNull();
  });
});
