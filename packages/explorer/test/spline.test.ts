import { expect, it } from 'vitest';
import { parseSpline, straight } from '../src/logic/spline.js';

it('writes a straight line as a curve', () => {
  expect(straight([0, 0], [3, 6])).toEqual([0, 0, 1, 2, 2, 4, 3, 6]);
});

it.each([
  ['one segment', '0,0 1,1 2,2 3,3', [0, 0, 1, 1, 2, 2, 3, 3]],
  ['two segments that share a point', '0,0 1,1 2,2 3,3 4,4 5,5 6,6', [0, 0, 1, 1, 2, 2, 3, 3, 3, 3, 4, 4, 5, 5, 6, 6]],
  ['a tip at each end', 's,-3,0 e,6,3 0,0 1,1 2,2 3,3', [-3, 0, -2, 0, -1, 0, 0, 0, 0, 0, 1, 1, 2, 2, 3, 3, 3, 3, 4, 3, 5, 3, 6, 3]],
  ['two curves', '0,0 1,1 2,2 3,3;9,9 8,8 7,7 6,6', [0, 0, 1, 1, 2, 2, 3, 3, 9, 9, 8, 8, 7, 7, 6, 6]],
  ['scientific numbers', ' 1e1,-2.5 1,1  2,2 3,3 ', [10, -2.5, 1, 1, 2, 2, 3, 3]],
])('reads %s', (_, pos, expected) => {
  expect(parseSpline(pos)).toEqual(expected);
});

it.each(['', 'oops', '0,0', '0,0 1,1 2,2', '0,0 1,1 2,2 3,3 4,4', '0,0 1,1 2,2 3,', '0,0 1,1 2,2 nan,3', '0,0 1,1 2,2 3,3;', 'e,1 0,0 1,1 2,2 3,3'])(
  'has nothing for %j',
  (pos) => {
    expect(parseSpline(pos)).toEqual([]);
  },
);
