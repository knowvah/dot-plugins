// @vitest-environment jsdom
import { renderDotHtml, renderDotSvg, resolveConfig, type DotSvgResult } from '@knowvah/dot-core';
import type { EngineName } from '@knowvah/dot-engine';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { readSettings, startBridge, type Bridge, type MarkdownSettings } from './bridge.js';

const GRAPH = 'digraph { a -> b }';
/** Two nodes, and an edge with a bend that no engine would choose. */
const POSITIONED_DOT = 'digraph { a [pos="0,0"]; b [pos="100,0"]; a -> b [pos="e,73,0 27,0 40,30 60,30 63,5"] }';
/**
 * That edge as it is drawn when the engine keeps the file's route, which only nop2 does.
 * Output of dot-engine 2.21.3. If an upgrade changes it, render POSITIONED_DOT with nop2 again.
 */
const KEPT_ROUTE = 'M54,-18C67,-48 87,-48 90,-23';

interface Call {
  dot: string;
  engine: string;
  useCurrentColor: boolean;
}

let calls: Call[];
let bridge: Bridge | undefined;

/** The real renderer, with a note of what it was asked. */
function render(dot: string, engine: string, useCurrentColor: boolean): DotSvgResult {
  calls.push({ dot, engine, useCurrentColor });
  return renderDotSvg(dot, engine as EngineName, resolveConfig({ useCurrentColor }));
}

function start(html: string, settings: Partial<MarkdownSettings> = {}, renderWith = render): void {
  bridge?.stop();
  document.body.innerHTML = html;
  bridge = startBridge({
    document,
    render: renderWith,
    settings: { defaultEngine: 'dot', useCurrentColor: false, ...settings },
  });
}

const fence = (className: string, source = GRAPH) => `<pre><code class="${className}">${source.replaceAll('<', '&lt;').replaceAll('>', '&gt;')}</code></pre>`;

/** The block as the IDE's preview writes it (read in the sandbox IDE): a copy button beside the code, and where the source is. */
const ideFence = (className: string, source = GRAPH) =>
  `<pre class="code-fence" md-src-pos="24..53"><div class="code-fence-highlighter-copy-button" data-fence-content="eA=="><img class="code-fence-highlighter-copy-button-icon"><span class="tooltiptext">Copy to clipboard</span></div><code class="${className}" md-src-pos="24..53"><span md-src-pos="24..31"></span><span md-src-pos="31..50" style="color: rgb(188, 190, 196);">${source.replaceAll('>', '&gt;')}</span></code></pre>`;

/** Lets everything that follows a change to the page run. */
const afterChange = () => new Promise<void>((resolve) => setTimeout(resolve, 0));

beforeEach(() => {
  calls = [];
});
// One document for all tests: a bridge left running would draw the next test's blocks.
afterEach(() => bridge?.stop());

describe('startBridge, a page of blocks', () => {
  it('replaces a dot block with its drawing, laid out by the default engine', () => {
    start(`<p>before</p>${fence('language-dot')}<p>after</p>`);

    expect(document.querySelector('pre')).toBeNull();
    const diagram = document.querySelector('.dot-diagram')!;
    expect(diagram.tagName).toBe('DIV');
    expect(diagram.querySelector('svg')!.querySelectorAll('g.node')).toHaveLength(2);
    expect(diagram.previousElementSibling!.textContent).toBe('before');
    expect(diagram.nextElementSibling!.textContent).toBe('after');
    expect(calls).toEqual([{ dot: GRAPH, engine: 'dot', useCurrentColor: false }]);
  });

  it('uses the default engine and the colour setting it was given', () => {
    start(fence('language-dot'), { defaultEngine: 'circo', useCurrentColor: true });

    expect(calls).toEqual([{ dot: GRAPH, engine: 'circo', useCurrentColor: true }]);
    expect(document.querySelector('.dot-diagram svg')!.outerHTML).toContain('currentColor');
  });

  it("uses a block's own engine before the default", () => {
    start(fence('language-dot-engine=neato'), { defaultEngine: 'circo' });

    expect(calls.map((call) => call.engine)).toEqual(['neato']);
    expect(document.querySelector('.dot-diagram svg')).not.toBeNull();
  });

  it('keeps the edge routes of the file in a block with engine=nop2', () => {
    start(fence('language-dot-engine=nop2', POSITIONED_DOT));

    expect(calls).toEqual([{ dot: POSITIONED_DOT, engine: 'nop2', useCurrentColor: false }]);
    expect(document.querySelector('.dot-diagram svg')!.outerHTML).toContain(KEPT_ROUTE);
  });

  it('draws a client or build block the same way, as VS Code does', () => {
    start(fence('language-dot-client') + fence('language-dot-build'));

    expect(document.querySelectorAll('.dot-diagram svg')).toHaveLength(2);
  });

  it('leaves a no-render block as code', () => {
    start(fence('language-dot-no-render'));

    expect(document.querySelector('pre > code')!.textContent).toBe(GRAPH);
    expect(document.querySelector('.dot-diagram')).toBeNull();
    expect(calls).toEqual([]);
  });

  it('leaves other languages alone', () => {
    const html = fence('language-python', 'print(1)') + fence('language-dotty') + fence('') + '<pre>plain</pre><code class="language-dot">inline</code>';
    start(html);

    expect(document.body.innerHTML).toBe(html);
    expect(calls).toEqual([]);
  });

  it('reads the source as text, whatever markup the preview put inside the block', () => {
    start('<pre><code class="language-dot"><span>digraph</span> { a -&gt; b }</code></pre>');

    expect(calls[0]!.dot).toBe(GRAPH);
  });

});

describe('startBridge, a graph that cannot be drawn', () => {
  it('shows an error box for a graph that cannot be drawn, with the place', () => {
    start(fence('language-dot', 'digraph { a -> }'));

    expect(document.querySelector('.dot-diagram')).toBeNull();
    const box = document.querySelector('.dot-diagram-error')!;
    expect(box.getAttribute('role')).toBe('alert');
    expect(box.querySelector('strong')!.textContent).toBe('Graphviz render error');
    expect(box.querySelector('code')!.textContent).toMatch(/^line 1, column \d+$/);
    expect(box.textContent).toContain('There is a syntax error in the DOT source.');
  });

  it.each(['digraph { a -> }', 'digraph { a -> b', 'not a graph'])('makes the error box of %j exactly as the render core does', (source) => {
    start(fence('language-dot', source));

    const expected = document.createElement('div');
    expected.innerHTML = renderDotHtml(source, 'dot', resolveConfig({}));
    expect(document.querySelector('.dot-diagram-error')!.outerHTML).toBe(expected.firstElementChild!.outerHTML);
  });

  it('makes the drawing exactly as the render core does', () => {
    start(fence('language-dot'));

    const expected = document.createElement('div');
    expected.innerHTML = renderDotHtml(GRAPH, 'dot', resolveConfig({}));
    expect(document.querySelector('.dot-diagram')!.outerHTML).toBe(expected.firstElementChild!.outerHTML);
  });

  it('puts an error message in as text, never as markup', () => {
    const failing = () => ({ error: { friendlyMessage: '<img src=x onerror=alert(1)>', message: '<b>detail</b>', location: { line: 2, column: 3 } } }) as DotSvgResult;
    start(fence('language-dot'), {}, failing);

    const box = document.querySelector('.dot-diagram-error')!;
    expect(box.querySelector('img')).toBeNull();
    expect(box.querySelector('b')).toBeNull();
    expect(box.textContent).toBe('Graphviz render error line 2, column 3<img src=x onerror=alert(1)><b>detail</b>');
    expect([...box.querySelectorAll('code')].map((code) => code.textContent)).toEqual(['line 2, column 3', '<b>detail</b>']);
  });

  it('leaves out the detail when it says the same as the message, and the place when there is none', () => {
    start(fence('language-dot'), {}, () => ({ error: { friendlyMessage: 'Same.', message: 'Same.' } }) as DotSvgResult);

    const box = document.querySelector('.dot-diagram-error')!;
    expect(box.textContent).toBe('Graphviz render errorSame.');
    expect(box.querySelector('code')).toBeNull();
  });

  it('says the graph could not be drawn when the renderer gives no reason, or breaks', () => {
    start(fence('language-dot'), {}, () => ({}));
    expect(document.querySelector('.dot-diagram-error')!.textContent).toBe('Graphviz render errorThe DOT graph could not be rendered.');

    start(fence('language-dot'), {}, () => {
      throw new Error('broken');
    });
    expect(document.querySelector('.dot-diagram-error')!.textContent).toBe('Graphviz render errorThe DOT graph could not be rendered.');
  });

});

describe('startBridge, a page that changes', () => {
  it('draws every block of a page, each once', () => {
    start(fence('language-dot') + fence('language-dot-engine=neato', 'graph { x -- y }') + fence('language-dot', 'digraph { a -> }'));

    expect(document.querySelectorAll('.dot-diagram')).toHaveLength(2);
    expect(document.querySelectorAll('.dot-diagram-error')).toHaveLength(1);
    expect(calls).toHaveLength(3);
  });

  it('draws blocks that the preview puts in later', async () => {
    start('<p>nothing yet</p>');
    expect(calls).toEqual([]);

    document.body.innerHTML = fence('language-dot', 'graph { x -- y }');
    await afterChange();

    expect(document.querySelector('.dot-diagram svg')).not.toBeNull();
    expect(calls.map((call) => call.dot)).toEqual(['graph { x -- y }']);
  });

  it('draws again when the preview replaces a drawing with a new block', async () => {
    start(fence('language-dot'));

    document.querySelector('.dot-diagram')!.outerHTML = fence('language-dot-engine=fdp', 'graph { p -- q }');
    await afterChange();

    expect(calls.map((call) => [call.dot, call.engine])).toEqual([[GRAPH, 'dot'], ['graph { p -- q }', 'fdp']]);
    expect(document.querySelector('pre')).toBeNull();
  });

  it('comes to rest after its own change to the page', async () => {
    start(fence('language-dot'));
    await afterChange();
    await afterChange();

    expect(calls).toHaveLength(1);
    expect(document.querySelectorAll('.dot-diagram')).toHaveLength(1);
  });

  it('draws a new block before the page can be painted with the code in it', async () => {
    start('');

    document.body.innerHTML = fence('language-dot');
    // No timer: only what was already queued when the page changed.
    await Promise.resolve();

    expect(document.querySelector('pre')).toBeNull();
    expect(document.querySelector('.dot-diagram svg')).not.toBeNull();
  });

});

describe('startBridge, the layouts it keeps', () => {
  it('lays a graph out once, however often the preview writes its block again', async () => {
    start(ideFence('language-dot') + '<p>text</p>');

    for (const text of ['one', 'two', 'three']) {
      // What the IDE's preview does at every edit: the drawing goes and the block is back.
      document.body.innerHTML = `${ideFence('language-dot')}<p>${text}</p>`;
      await afterChange();
    }

    expect(calls).toHaveLength(1);
    expect(document.querySelector('.dot-diagram svg')!.querySelectorAll('g.node')).toHaveLength(2);
    expect(document.querySelector('pre')).toBeNull();
  });

  it('lays out two blocks with the same source and engine once', () => {
    start(fence('language-dot') + fence('language-dot') + fence('language-dot-engine=neato'));

    expect(calls.map((call) => call.engine)).toEqual(['dot', 'neato']);
    expect(document.querySelectorAll('.dot-diagram svg')).toHaveLength(3);
  });

  it('keeps an error, too, and shows it again without asking the renderer', async () => {
    start(fence('language-dot', 'digraph { a -> }'));
    const first = document.querySelector('.dot-diagram-error')!.outerHTML;

    document.body.innerHTML = fence('language-dot', 'digraph { a -> }');
    await afterChange();

    expect(calls).toHaveLength(1);
    expect(document.querySelector('.dot-diagram-error')!.outerHTML).toBe(first);
  });

  it('forgets a drawing that is no longer on the page', async () => {
    start(fence('language-dot', 'graph { a }'));

    document.body.innerHTML = fence('language-dot', 'graph { b }');
    await afterChange();
    document.body.innerHTML = fence('language-dot', 'graph { a }');
    await afterChange();

    expect(calls.map((call) => call.dot)).toEqual(['graph { a }', 'graph { b }', 'graph { a }']);
  });

});

describe("startBridge, the IDE's own markup", () => {
  it('reads the source from the code alone, not from the copy button the preview puts beside it', () => {
    start(ideFence('language-dot-engine=neato'));

    expect(calls).toEqual([{ dot: GRAPH, engine: 'neato', useCurrentColor: false }]);
  });

  it("gives the drawing the block's place in the source, which the preview scrolls by", () => {
    start(ideFence('language-dot') + fence('language-dot', 'graph { z }') + ideFence('language-dot', 'digraph { a -> }'));

    const [first, second] = document.querySelectorAll('.dot-diagram');
    expect(first!.getAttribute('md-src-pos')).toBe('24..53');
    expect(second!.hasAttribute('md-src-pos')).toBe(false);
    expect(document.querySelector('.dot-diagram-error')!.getAttribute('md-src-pos')).toBe('24..53');
  });

});

describe('startBridge, new settings', () => {
  it('draws every diagram again from its kept source when the settings change', () => {
    start(fence('language-dot') + fence('language-dot-engine=neato', 'graph { x -- y }') + fence('language-dot', 'digraph { a -> }'));
    calls = [];

    bridge!.setSettings({ defaultEngine: 'circo', useCurrentColor: true });

    expect(calls).toEqual([
      { dot: GRAPH, engine: 'circo', useCurrentColor: true },
      { dot: 'graph { x -- y }', engine: 'neato', useCurrentColor: true },
      { dot: 'digraph { a -> }', engine: 'circo', useCurrentColor: true },
    ]);
    expect(document.querySelectorAll('.dot-diagram')).toHaveLength(2);
    expect(document.querySelectorAll('.dot-diagram-error')).toHaveLength(1);
    expect(document.querySelector('.dot-diagram svg')!.outerHTML).toContain('currentColor');
  });

  it('draws nothing again when the settings it gets are the ones it has', () => {
    start(fence('language-dot'));
    calls = [];

    bridge!.setSettings({ defaultEngine: 'dot', useCurrentColor: false });

    expect(calls).toEqual([]);
  });

  it("leaves alone what the page's own HTML put under the same class names", () => {
    const own = '<div class="dot-diagram">a picture of my own</div><div class="dot-diagram-error">a note of my own</div>';
    start(own);

    bridge!.setSettings({ defaultEngine: 'circo', useCurrentColor: true });

    expect(document.body.innerHTML).toBe(own);
    expect(calls).toEqual([]);
  });

  it('uses the new settings for blocks that come later', async () => {
    start('');
    bridge!.setSettings({ defaultEngine: 'twopi', useCurrentColor: false });

    document.body.innerHTML = fence('language-dot');
    await afterChange();

    expect(calls.map((call) => call.engine)).toEqual(['twopi']);
  });

});

describe('startBridge, start and stop', () => {
  it('does nothing more after it is stopped', async () => {
    start('');
    bridge!.stop();

    document.body.innerHTML = fence('language-dot');
    await afterChange();
    bridge!.setSettings({ defaultEngine: 'circo', useCurrentColor: true });

    expect(calls).toEqual([]);
    expect(document.querySelector('pre')).not.toBeNull();
  });

  it('draws nothing when it was stopped before the page had loaded', () => {
    const loading = document.implementation.createHTMLDocument();
    Object.defineProperty(loading, 'readyState', { value: 'loading', configurable: true });
    loading.body.innerHTML = fence('language-dot');

    bridge = startBridge({ document: loading, render, settings: { defaultEngine: 'dot', useCurrentColor: false } });
    bridge.stop();
    loading.dispatchEvent(new Event('DOMContentLoaded'));

    expect(calls).toEqual([]);
    expect(loading.querySelector('pre')).not.toBeNull();
  });

  it('waits for a page that is still loading', () => {
    const loading = document.implementation.createHTMLDocument();
    Object.defineProperty(loading, 'readyState', { value: 'loading', configurable: true });
    loading.body.innerHTML = fence('language-dot');

    bridge = startBridge({ document: loading, render, settings: { defaultEngine: 'dot', useCurrentColor: false } });
    expect(calls).toEqual([]);
    loading.dispatchEvent(new Event('DOMContentLoaded'));

    expect(calls).toHaveLength(1);
    expect(loading.querySelector('.dot-diagram svg')).not.toBeNull();
  });
});

describe('readSettings', () => {
  it('takes the two settings', () => {
    expect(readSettings({ defaultEngine: 'neato', useCurrentColor: true })).toEqual({ defaultEngine: 'neato', useCurrentColor: true });
  });

  it('reads them from JSON text, as they come through the pipe', () => {
    expect(readSettings('{"defaultEngine":"fdp","useCurrentColor":false}')).toEqual({ defaultEngine: 'fdp', useCurrentColor: false });
  });

  it.each([undefined, null, 7, 'not json', '[]', {}, { defaultEngine: 5, useCurrentColor: 'yes' }])('falls back to dot and black for %j', (value) => {
    expect(readSettings(value)).toEqual({ defaultEngine: 'dot', useCurrentColor: false });
  });

  it('keeps the part that is right', () => {
    expect(readSettings({ defaultEngine: 'circo' })).toEqual({ defaultEngine: 'circo', useCurrentColor: false });
    expect(readSettings({ useCurrentColor: true, extra: 1 })).toEqual({ defaultEngine: 'dot', useCurrentColor: true });
  });
});
