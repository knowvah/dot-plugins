import { join } from 'node:path';
import { expect, it } from 'vitest';
import { GRAPHS_DIR_VARIABLE, realGraphPath } from './helpers/graphs.js';

it('finds the real graphs only when the variable is set', () => {
  expect(realGraphPath('world', {})).toBeNull();
  expect(realGraphPath('4elt', { [GRAPHS_DIR_VARIABLE]: '/graphs' })).toBe(join('/graphs', '4elt.gv'));
});
