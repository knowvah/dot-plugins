import { expect, it } from 'vitest';
import { toWebColors } from '../src/logic/web-colors.js';

const attribute = (key: string, value: string, html = false) => () => [{ key, value, html }];

it.each([
  ['green', '#00ff00', '#008000'],
  ['Gray', '#c0c0c0', '#808080'],
  ['grey', '#c0c0c0', '#808080'],
  ['maroon', '#b03060', '#800000'],
  ['purple', '#a020f0', '#800080'],
])('shows %s as the web does', (name, graphviz, web) => {
  const steps = (color: string) => `c 7 -${color} C 9 -${color}80 E 1 1 1 1 `;
  expect(toWebColors(steps(graphviz), attribute('color', name))).toBe(steps(web));
});

it.each([
  ['fillcolor', 'red;0.3:green', false],
  ['fillcolor', 'green:red', false],
  ['label', '<table bgcolor="green"><tr><td>x</td></tr></table>', true],
  ['label', "<font color='red:green'>x</font>", true],
])('finds the name in %s: %s', (key, value, html) => {
  expect(toWebColors('c 7 -#00ff00 ', attribute(key, value, html))).toBe('c 7 -#008000 ');
});

it.each([
  ['color', '#00ff00'],
  ['color', 'lime'],
  ['color', '/x11/green'],
  ['color', 'darkgreen'],
  ['comment', 'green'],
])('keeps the color for %s: %s', (key, value) => {
  expect(toWebColors('c 7 -#00ff00 ', attribute(key, value))).toBe('c 7 -#00ff00 ');
});

it('changes gradients, but not text or longer numbers', () => {
  const green = attribute('fillcolor', 'green');
  expect(toWebColors('C 42 -[27 73 27 109 2 0 7 -#ff0000 1 7 -#00ff00] ', green)).toBe('C 42 -[27 73 27 109 2 0 7 -#ff0000 1 7 -#008000] ');
  expect(toWebColors('T 1 1 0 9 8 -x#00ff00 ', green)).toBe('T 1 1 0 9 8 -x#00ff00 ');
  expect(toWebColors('c 8 -#00ff00a ', green)).toBe('c 8 -#00ff00a ');
});

it('does not read attributes when no color could change', () => {
  const read = () => { throw new Error('read'); };
  expect(toWebColors('c 7 -#ff0000 ', read)).toBe('c 7 -#ff0000 ');
});
