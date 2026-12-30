import { describe, it, expect } from 'vitest';
import MarkdownIt from 'markdown-it';
import dotMarkdown, {
  emitDotDiagramElement,
  type ResolvedConfig,
} from './index.js';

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
  options: Parameters<typeof dotMarkdown>[1] = {},
): string {
  const md = new MarkdownIt();
  dotMarkdown(md, options);
  return md.render('```' + info + '\n' + body + '\n```\n');
}

describe('dotMarkdown — build mode', () => {
  it('renders valid DOT to inline SVG', () => {
    const out = render('dot', 'digraph { a -> b }');
    expect(out).toContain('<div class="dot-diagram">');
    expect(out).toContain('<svg');
  });
  it('emits an error panel on invalid DOT', () => {
    expect(render('dot', 'nope {{{')).toContain('dot-diagram-error');
  });
  it('renders an unknown engine as an error panel, not a build crash', () => {
    // dot-engine 2.x throws a TypeError for an unregistered engine.
    const out = render('dot engine=foo', 'digraph { a -> b }');
    expect(out).toContain('dot-diagram-error');
    expect(out).toContain('Received &quot;foo&quot;');
    expect(out).not.toContain('<svg');
  });
  it('honors a per-block engine', () => {
    expect(render('dot engine=neato', 'graph{a--b--c--a}')).toContain('<svg');
  });
  it('keeps the edge routes of the file with engine=nop2', () => {
    expect(render('dot engine=nop2', POSITIONED_DOT)).toContain(KEPT_ROUTE);
  });
  it('accepts a mixed-case engine name (normalized)', () => {
    const out = render('dot engine=NEATO', 'graph{a--b--c--a}');
    expect(out).toContain('<svg');
    expect(out).not.toContain('dot-diagram-error');
  });
});

describe('dotMarkdown — client mode', () => {
  it('emits <dot-diagram> by default', () => {
    const out = render('dot client', 'digraph { a -> b }');
    expect(out).toContain('<dot-diagram ');
    expect(out).toContain('graph=');
    expect(out).not.toContain('<svg');
  });
  it('passes engine and use-current-color', () => {
    const out = render('dot engine=neato client', 'graph{a--b}', {
      useCurrentColor: true,
    });
    expect(out).toContain('engine="neato"');
    expect(out).toContain('use-current-color');
  });
  it('hands engine=nop2 and the unchanged graph to the component', () => {
    const out = render('dot engine=nop2 client', POSITIONED_DOT);
    expect(out).toContain('<dot-diagram ');
    expect(out).toContain('engine="nop2"');
    expect(out).not.toContain('<svg');
    // The fence's content ends with a newline.
    expect(out).toContain('graph="' + encodeURIComponent(POSITIONED_DOT + '\n') + '"');
  });
  it('honors a custom emitClient', () => {
    const out = render('dot client', 'digraph{a->b}', {
      emitClient: (_dot, engine) => `<x-dot engine="${engine}"/>`,
    });
    expect(out).toContain('<x-dot engine="dot"/>');
    expect(out).not.toContain('<dot-diagram');
  });
  it('supports a global client default', () => {
    expect(render('dot', 'digraph{a->b}', { mode: 'client' })).toContain(
      '<dot-diagram',
    );
  });
});

describe('dotMarkdown — delegation', () => {
  it('delegates non-DOT and no-render blocks', () => {
    expect(render('js', 'const x = 1;')).toContain('const x = 1;');
    expect(render('dot no-render', 'digraph{a->b}')).not.toContain('<svg');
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

describe('emitDotDiagramElement', () => {
  it('produces a <dot-diagram> tag with the encoded graph', () => {
    const cfg = {
      wrapperClass: 'dot-diagram',
      useCurrentColor: true,
    } as ResolvedConfig;
    const out = emitDotDiagramElement('digraph{a->b}', 'dot', cfg);
    expect(out).toContain('<dot-diagram ');
    expect(out).toContain('use-current-color');
    expect(decodeURIComponent(out.match(/graph="([^"]*)"/)![1])).toBe(
      'digraph{a->b}',
    );
  });
});

describe('dotMarkdown — live resolvers', () => {
  const BLOCK = '```dot\ndigraph { a -> b }\n```\n';

  it('reads resolveDefaultEngine per render (not captured at install)', () => {
    let engine = 'dot';
    const calls: string[] = [];
    const md = new MarkdownIt();
    dotMarkdown(md, {
      resolveDefaultEngine: () => {
        calls.push(engine);
        return engine;
      },
    });
    md.render(BLOCK);
    engine = 'neato';
    md.render(BLOCK);
    expect(calls).toEqual(['dot', 'neato']); // read fresh each render
  });

  it('lets a per-block engine= win over the resolver', () => {
    let called = false;
    const md = new MarkdownIt();
    dotMarkdown(md, {
      resolveDefaultEngine: () => {
        called = true;
        return 'neato';
      },
    });
    md.render('```dot engine=circo\ngraph { a -- b }\n```\n');
    expect(called).toBe(false); // `??` short-circuits when the block sets one
  });

  it('falls back to the static default when the resolver returns undefined', () => {
    const md = new MarkdownIt();
    dotMarkdown(md, {
      defaultEngine: 'neato',
      resolveDefaultEngine: () => undefined,
    });
    expect(md.render(BLOCK)).toContain('<svg'); // renders via the static default
  });

  it('reads resolveUseCurrentColor per render', () => {
    let useCurrentColor = false;
    const md = new MarkdownIt();
    dotMarkdown(md, { resolveUseCurrentColor: () => useCurrentColor });
    expect(md.render(BLOCK)).not.toContain('currentColor');
    useCurrentColor = true;
    expect(md.render(BLOCK)).toContain('currentColor');
  });
});
