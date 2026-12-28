import { parse, render } from '@knowvah/dot-engine';
import { readGraph } from '@knowvah/dot-engine/api';
import { expect, it } from 'vitest';
import { parseXdot } from '../src/logic/xdot.js';

it('reads every kind of step', () => {
  expect(
    parseXdot(
      'c 7 -#000000 C 4 -blue E 1 2 3 4 e 5 6 7 8 P 3 0 0 1 0 1 1 p 2 0 0 2 2 b 4 0 0 1 1 2 2 3 3 B 4 0 0 1 2 3 4 5 6 ' +
        'L 2 0 0 9 9 F 14 11 -Times-Roman t 5 T 10 20 -1 30 5 -a b c S 6 -dashed ',
    ),
  ).toEqual([
    { op: 'pen', paint: '#000000' },
    { op: 'fill', paint: 'blue' },
    { op: 'oval', filled: true, x: 1, y: 2, rx: 3, ry: 4 },
    { op: 'oval', filled: false, x: 5, y: 6, rx: 7, ry: 8 },
    { op: 'polygon', filled: true, points: [0, 0, 1, 0, 1, 1] },
    { op: 'polygon', filled: false, points: [0, 0, 2, 2] },
    { op: 'curve', filled: true, points: [0, 0, 1, 1, 2, 2, 3, 3] },
    { op: 'curve', filled: false, points: [0, 0, 1, 2, 3, 4, 5, 6] },
    { op: 'line', points: [0, 0, 9, 9] },
    { op: 'font', size: 14, name: 'Times-Roman' },
    { op: 'flags', bits: 5 },
    { op: 'text', x: 10, y: 20, align: -1, width: 30, text: 'a b c' },
    { op: 'style', style: 'dashed' },
  ]);
});

it('reads both kinds of gradient', () => {
  expect(parseXdot('C 49 -[22.4 46.4 92.4 46.4 2 0 7 -#ff0000 1 7 -#0000ff] c 39 -(1 2 3 4 5 6 2 0 3 -red 0.5 6 -yellow )')).toEqual([
    {
      op: 'fill',
      paint: { kind: 'linear', from: [22.4, 46.4], to: [92.4, 46.4], stops: [{ at: 0, color: '#ff0000' }, { at: 1, color: '#0000ff' }] },
    },
    { op: 'pen', paint: { kind: 'radial', from: [1, 2, 3], to: [4, 5, 6], stops: [{ at: 0, color: 'red' }, { at: 0.5, color: 'yellow' }] } },
  ]);
});

it('counts text in bytes', () => {
  const steps = parseXdot('T 0 0 0 9 6 -東京 T 0 0 0 9 4 -🚀 T 0 0 1 9 2 -é T 0 0 0 9 3 -- P');
  expect(steps.map((step) => (step.op === 'text' ? [step.text, step.align] : step.op))).toEqual([
    ['東京', 0], ['🚀', 0], ['é', 1], ['- P', 0],
  ]);
});

it('reads the place, size and name of an image, whatever the name', () => {
  expect(parseXdot('I 1 -2 30 4.5 9 -_image_0_ I 0 0 9 9 5 -x.png e 1 1 1 1 ')).toEqual([
    { op: 'image', x: 1, y: -2, width: 30, height: 4.5, name: '_image_0_' },
    { op: 'image', x: 0, y: 0, width: 9, height: 9, name: 'x.png' },
    expect.objectContaining({ op: 'oval' }),
  ]);
});

it.each([
  ['nothing', '', 0],
  ['an unknown step', 'e 1 1 1 1 Z 5', 1],
  ['the name of an object method', 'constructor 1', 0],
  ['a missing number', 'e 1 1 1 1 e 1 1', 1],
  ['a word for a number', 'e 1 1 1 1 e 1 1 x 1', 1],
  ['a number that is too large', 'e 1 1 1 1e999', 0],
  ['more points promised than given', 'e 1 1 1 1 P 1000000000 0 0', 1],
  ['a text without its dash', 'e 1 1 1 1 S 5 solid', 1],
  ['a text cut short', 'S 500 -solid', 1],
  ['a gradient cut short', 'e 1 1 1 1 C 5 -[1 2 ', 1],
])('stops quietly at %s', (_, source, count) => {
  expect(parseXdot(source)).toHaveLength(count);
});

it('reads all that dot-engine writes', () => {
  const source = String.raw`digraph {
    a [label="q\"uo\\te\nänd 東京", shape=record, style=filled, fillcolor="red:blue"]
    b [label=<<b>hi</b> <u>there</u>>, shape=doublecircle]; a -> b [label="x y", headlabel=h, taillabel=t, dir=both, style=dashed]
  }`;
  const reader = readGraph(parse(render(parse(source), 'xdot', { engine: 'dot' })));
  const texts: string[] = [];
  for (const item of [...reader.nodes(), ...reader.edges()]) {
    for (const { key, value } of item.attributes()) {
      if (!key.startsWith('_')) continue;
      // A step that was cut short or misread would leave a different count than there are steps in the text.
      const steps = parseXdot(`${value} S 3 -end`);
      expect(steps.at(-1)).toEqual({ op: 'style', style: 'end' });
      texts.push(...steps.flatMap((step) => (step.op === 'text' ? [step.text] : [])));
    }
  }
  expect(texts).toEqual(['q"uo\\te', 'änd 東京', 'hi', ' ', 'there', 'h', 'x y', 't']);
});
