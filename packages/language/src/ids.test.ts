import { describe, expect, it } from 'vitest';
import { idText, isHtmlId, quoteIfNeeded } from './ids.js';

/** `[raw, text]`: the source of an id and the name or value it stands for. T20 has the same cases. */
const ID_TEXT_CASES: [raw: string, text: string][] = [
  ['a', 'a'],
  ['A_1', 'A_1'],
  ['größe', 'größe'],
  ['1.5', '1.5'],
  ['-.5', '-.5'],
  ['"a"', 'a'],
  ['""', ''],
  ['"a b"', 'a b'],
  ['"say \\"hi\\""', 'say "hi"'],
  ['"back\\\\"', 'back\\\\'],
  ['"tab\\t \\N \\l"', 'tab\\t \\N \\l'],
  ['"one\\\ntwo"', 'onetwo'],
  ['"one\ntwo"', 'one\ntwo'],
  ['"one\\\r\ntwo"', 'one\\\r\ntwo'],
  ['"a" + "b"', 'ab'],
  ['"a"+"b"+"c"', 'abc'],
  ['"a" /* joined */ +\n  "b"', 'ab'],
  ['"a" + <b>', 'ab'],
  ['<b> + "a"', 'ba'],
  ['<<i>x</i>> + <y>', '<i>x</i>y'],
  ['<b>', '<b>'],
  ['<<b>bold</b>>', '<<b>bold</b>>'],
  ['"abc', 'abc'],
  ['"abc\\"', 'abc"'],
  ['"', ''],
  ['<a<b>', '<a<b>'],
  ['"a" + <b<c>', 'ab<c>'],
  ['"a" + "b', 'ab'],
];

/** `[name, written]`: a name and how it is written in DOT. T20 has the same cases. */
const QUOTE_CASES: [name: string, written: string][] = [
  ['ab', 'ab'],
  ['ab cd', '"ab cd"'],
  ['node', '"node"'],
  ['Node', '"Node"'],
  ['EDGE', '"EDGE"'],
  ['graph', '"graph"'],
  ['digraph', '"digraph"'],
  ['subgraph', '"subgraph"'],
  ['strict', '"strict"'],
  ['nodes', 'nodes'],
  ['1.5', '1.5'],
  ['-1', '-1'],
  ['.5', '.5'],
  ['1.', '1.'],
  ['1e5', '"1e5"'],
  ['1.2.3', '"1.2.3"'],
  ['9lives', '"9lives"'],
  ['-', '"-"'],
  ['a"b', '"a\\"b"'],
  ['"', '"\\""'],
  ['', '""'],
  ['_x', '_x'],
  ['größe', 'größe'],
  ['日本語', '日本語'],
  ['a-b', '"a-b"'],
  ['a.b', '"a.b"'],
  ['a:b', '"a:b"'],
  ['a\nb', '"a\nb"'],
  ['<b>', '"<b>"'],
  ['a#b', '"a#b"'],
  ['\uFEFF', '"\uFEFF"'],
];

describe('idText', () => {
  it.each(ID_TEXT_CASES)('reads %j as %j', (raw, text) => {
    expect(idText(raw)).toBe(text);
  });
});

describe('isHtmlId', () => {
  it.each(['<b>', '<<b>bold</b>>', '<a<b>', '<>'])('is true for the one HTML string %s', (raw) => {
    expect(isHtmlId(raw)).toBe(true);
  });

  it.each(['a', '"<b>"', '"a" + <b>', '<b> + "a"', '<a> + <b>', '1'])('is false for %s', (raw) => {
    expect(isHtmlId(raw)).toBe(false);
  });
});

describe('quoteIfNeeded', () => {
  it.each(QUOTE_CASES)('writes the name %j as %j', (name, written) => {
    expect(quoteIfNeeded(name)).toBe(written);
  });

  it.each(QUOTE_CASES)('writes %j so that it reads back as the same name', (name, written) => {
    expect(idText(written)).toBe(name);
    expect(isHtmlId(written)).toBe(false);
  });

  it('cannot write a name with a backslash in front of a quote or at the end: no DOT string reads as it', () => {
    expect(idText(quoteIfNeeded('a\\'))).not.toBe('a\\');
    expect(idText(quoteIfNeeded('a\\"b'))).not.toBe('a\\"b');
  });
});
