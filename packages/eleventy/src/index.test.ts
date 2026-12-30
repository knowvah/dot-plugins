import { describe, it, expect, vi } from 'vitest';
import MarkdownIt, { type MarkdownIt as MarkdownItInstance } from 'markdown-it';
import eleventyPluginDot, { installDotFence } from './index.js';

/** Two nodes, and an edge with a bend that no engine would choose. */
const POSITIONED_DOT = 'digraph { a [pos="0,0"]; b [pos="100,0"]; a -> b [pos="e,73,0 27,0 40,30 60,30 63,5"] }';
/**
 * That edge as it is drawn when the engine keeps the file's route, which only nop2 does.
 * Output of dot-engine 2.21.3. If an upgrade changes it, render POSITIONED_DOT with nop2 again.
 */
const KEPT_ROUTE = 'M54,-18C67,-48 87,-48 90,-23';

function render(
  info: string,
  body: string,
  options: Parameters<typeof installDotFence>[1] = {},
): string {
  const md = new MarkdownIt();
  installDotFence(md, options);
  return md.render('```' + info + '\n' + body + '\n```\n');
}

describe('installDotFence (build mode)', () => {
  it('renders a valid DOT block to inline SVG', () => {
    const out = render('dot', 'digraph { a -> b }');
    expect(out).toContain('<div class="dot-diagram">');
    expect(out).toContain('<svg');
    expect(out).not.toContain('<?xml');
  });

  it('renders an error panel on invalid DOT', () => {
    const out = render('dot', 'nope {{{');
    expect(out).toContain('dot-diagram-error');
    expect(out).not.toContain('<svg');
  });

  it('honors a per-block engine', () => {
    const out = render('dot engine=neato', 'graph { a -- b -- c -- a }');
    expect(out).toContain('<svg');
    expect(out).not.toContain('dot-diagram-error');
  });

  it('keeps the edge routes of the file with engine=nop2', () => {
    expect(render('dot engine=nop2', POSITIONED_DOT)).toContain(KEPT_ROUTE);
  });

  it('delegates non-DOT languages to the previous fence rule', () => {
    const out = render('js', 'const x = 1;');
    expect(out).not.toContain('<svg');
    expect(out).toContain('const x = 1;');
  });

  it('delegates no-render blocks (kept as source)', () => {
    expect(render('dot no-render', 'digraph{a->b}')).not.toContain('<svg');
  });

  it('emits a <dot-diagram> web component for client blocks', () => {
    const out = render('dot client', 'digraph{a->b}');
    expect(out).toContain('<dot-diagram ');
    expect(out).not.toContain('<svg');
  });

  it('hands engine=nop2 and the unchanged graph to the component', () => {
    const out = render('dot engine=nop2 client', POSITIONED_DOT);
    expect(out).toContain('<dot-diagram ');
    expect(out).toContain('engine="nop2"');
    expect(out).not.toContain('<svg');
    // The fence's content ends with a newline.
    expect(out).toContain('graph="' + encodeURIComponent(POSITIONED_DOT + '\n') + '"');
  });

  it('respects renderLanguage', () => {
    expect(
      render('dot', 'digraph{a->b}', { renderLanguage: 'graphviz' }),
    ).not.toContain('<svg');
    expect(
      render('graphviz', 'digraph{a->b}', { renderLanguage: 'graphviz' }),
    ).toContain('<svg');
  });
});

describe('eleventyPluginDot', () => {
  it('amends the markdown library with the DOT fence renderer', () => {
    const md = new MarkdownIt();
    const eleventyConfig = {
      amendLibrary: vi.fn((name: string, cb: (m: MarkdownItInstance) => void) => {
        if (name === 'md') cb(md);
      }),
    };
    eleventyPluginDot(eleventyConfig, {});
    expect(eleventyConfig.amendLibrary).toHaveBeenCalledWith(
      'md',
      expect.any(Function),
    );
    // the callback actually installed the renderer:
    expect(md.render('```dot\ndigraph{a->b}\n```')).toContain('<svg');
  });
});
