import { expect, it } from 'vitest';
import { countText, placeText, stepTo } from '../src/logic/matches.js';

it.each([
  [-1, 1, 0], [-1, -1, 4], [0, 1, 1], [4, 1, 0], [0, -1, 4],
] as const)('steps from %d by %d to %d of five', (current, by, expected) => {
  expect(stepTo(current, by, 5)).toBe(expected);
});

it.each([
  [0, 0, 'No matches'], [1, 1, '1 match'], [100, 100, '100 matches'], [43_445, 100, '43,445 matches, first 100 listed'],
])('counts %d matches with %d listed', (count, listed, expected) => {
  expect(countText(count, listed)).toBe(expected);
});

it('says which match is shown', () => {
  expect(placeText(1_233, 43_445)).toBe('1,234 of 43,445');
});
