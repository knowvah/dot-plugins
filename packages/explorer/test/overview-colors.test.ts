import { expect, it } from 'vitest';
import { overviewColors } from '../src/logic/overview-colors.js';

const BLACK = [0, 0, 0, 255];
const CLEAR = [0, 0, 0, 0];

it.each([
  ['nothing', '', BLACK, CLEAR],
  ['a line and a fill', 'c 7 -#ff0000 C 7 -#D3d3D3 E 1 1 1 1 ', [255, 0, 0, 255], [0xd3, 0xd3, 0xd3, 255]],
  ['a fill that nothing uses', 'C 7 -#d3d3d3 c 7 -#00ff00 e 1 1 1 1 ', [0, 255, 0, 255], CLEAR],
  ['an opacity', 'c 9 -#01020380 C 9 -#fffffe00 P 3 0 0 1 1 2 2 ', [1, 2, 3, 128], [255, 255, 254, 0]],
  ['a gradient', 'c 7 -#000000 C 49 -[22.4 46.4 92.4 46.4 2 0 7 -#ff0000 1 7 -#0000ff] P 4 0 0 ', BLACK, [255, 0, 0, 255]],
  ['a name, which is left to the exact drawing', 'c 4 -blue C 3 -red E 1 1 1 1 S 7 -#123456 ', BLACK, CLEAR],
])('reads %s', (_, steps, line, fill) => {
  expect(overviewColors(steps)).toEqual({ line, fill });
});
