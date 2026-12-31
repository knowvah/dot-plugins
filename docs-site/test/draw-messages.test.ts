// SPDX-License-Identifier: EPL-2.0
import { afterEach, describe, expect, it, vi } from 'vitest';
import { agseterrf, renderSvg } from '@knowvah/dot-engine';
import { drawWithMessages, splitMessages } from '../.vitepress/theme/draw-messages.ts';

const draw = (source: string) => {
  vi.spyOn(console, 'warn').mockImplementation(() => {});
  vi.spyOn(console, 'error').mockImplementation(() => {});
  return drawWithMessages({ renderSvg, agseterrf }, source, 'dot');
};
afterEach(() => vi.restoreAllMocks());

describe('splitMessages', () => {
  it('keeps the lines that continue a message with it', () => {
    expect(splitMessages('Error: bad tag\n... x ...\nin label of node a\nWarning: other\n'))
      .toEqual(['Error: bad tag\n... x ...\nin label of node a', 'Warning: other']);
  });

  it('shows a repeated message once', () => {
    expect(splitMessages('Warning: same\nWarning: same\n')).toEqual(['Warning: same']);
  });

  it('is empty without messages', () => {
    expect(splitMessages('')).toEqual([]);
  });
});

describe('drawWithMessages', () => {
  it('gives the drawing and no messages when all is well', () => {
    const { svg, messages } = draw('digraph { a -> b }');
    expect(svg).toContain('<title>a&#45;&gt;b</title>');
    expect(messages).toEqual([]);
  });

  it('gives the drawing and the warning for an unknown shape', () => {
    const { svg, messages } = draw('digraph { a [shape=bx] }');
    expect(svg).toContain('<title>a</title>');
    expect(messages).toEqual(['Warning: using box for unknown shape bx']);
  });

  it('names the line of a syntax error, without the list of expected characters', () => {
    expect(draw('digraph {\n  a -> }'))
      .toEqual({ svg: null, messages: ["Error: syntax error in line 2 near '}'"] });
  });

  it('adds what the parser knows about a wrong edge operator', () => {
    expect(draw('graph { a -> b }')).toEqual({
      svg: null,
      messages: [
        "Error: syntax error in line 1 near '->'",
        "directed edge operator '->' is not allowed in an undirected graph; use '--'",
      ],
    });
  });

  it('still writes the messages to the console', () => {
    draw('digraph { a [shape=bx] }');
    expect(vi.mocked(console.warn).mock.calls).toEqual([['Warning: using box for unknown shape bx']]);
    draw('digraph { a -> }');
    expect(vi.mocked(console.error).mock.calls).toEqual([["Error: syntax error in line 1 near '}'"]]);
  });

  it('gives an error that the library did not print', () => {
    const lib = { renderSvg: (): string => { throw 'no memory'; }, agseterrf };
    const said = vi.spyOn(console, 'error').mockImplementation(() => {});
    expect(drawWithMessages(lib, 'graph {}', 'dot')).toEqual({ svg: null, messages: ['no memory'] });
    expect(said.mock.calls).toEqual([['no memory']]);
  });

  it('gives a list of expected characters when Graphviz did not say what is wrong', () => {
    const said = vi.spyOn(console, 'error').mockImplementation(() => {});
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    const error = new Error('Expected "x"');
    let print: ((message: string) => void) | null = null;
    const lib = {
      agseterrf: ((next: typeof print) => { const before = print; print = next; return before; }) as typeof agseterrf,
      renderSvg: (): string => { print?.('Warning: odd\n'); throw error; },
    };
    expect(drawWithMessages(lib, '', 'dot')).toEqual({ svg: null, messages: ['Warning: odd', 'Expected "x"'] });
    expect(said.mock.calls).toEqual([[error]]);
  });

  it('puts the previous message function back, also after an error', () => {
    const mine = () => {};
    const before = agseterrf(mine);
    draw('digraph { a -> }');
    expect(agseterrf(before)).toBe(mine);
  });
});
