// SPDX-License-Identifier: EPL-2.0
// @vitest-environment jsdom
/** What a reader can do with a live sample. */
import { EstimateTextMeasurer, setTextMeasurer } from '@knowvah/dot-engine';
import { createSSRApp, h, nextTick, reactive, ref, type Component } from 'vue';
import { renderToString } from 'vue/server-renderer';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import DotSample from '../.vitepress/theme/DotSample.vue';
import { EN_COMPONENTS } from '../.vitepress/theme/strings.ts';
import { RENDER_DELAY_MS } from '../.vitepress/theme/use-dot-editor.ts';
import { mount } from './helpers/mount.ts';
import { comeNear, FakeObserver, useFakeObserver } from './helpers/observer.ts';

const highlighter = vi.hoisted(() => ({ fails: false, asked: 0, breaksOn: '' }));
vi.mock('shiki/core', async (original) => {
  const shiki = await original<typeof import('shiki/core')>();
  return {
    ...shiki,
    createHighlighterCore: async (options: Parameters<typeof shiki.createHighlighterCore>[0]) => {
      highlighter.asked += 1;
      if (highlighter.fails) throw new Error('no highlighter');
      const real = await shiki.createHighlighterCore(options);
      const codeToHtml: typeof real.codeToHtml = (text, how) => {
        if (highlighter.breaksOn && text.includes(highlighter.breaksOn)) throw new Error('no colours');
        return real.codeToHtml(text, how);
      };
      return { ...real, codeToHtml };
    },
  };
});
const TOOLS = '../.vitepress/theme/dot-tools.ts';
vi.mock('vitepress', () => ({
  useData: () => ({
    lang: ref('xx-XX'),
    theme: ref({ componentsByLang: { 'xx-XX': { ...EN_COMPONENTS, reset: 'Rexet' } } }),
  }),
}));

// jsdom has no canvas to measure text with.
setTextMeasurer(new EstimateTextMeasurer());

const TEXT = 'digraph { first -> second [color="red:blue"] }';

interface Sample {
  root: HTMLElement;
  input: HTMLTextAreaElement;
  drawing: () => Element;
  /** The names of the nodes and edges in the drawing. */
  titles: () => string[];
  messages: () => string;
  resetButton: () => HTMLButtonElement | null;
  type: (text: string) => Promise<void>;
  remove: () => void;
}

function sampleOf(source: string, engine = 'dot', component: Component = DotSample): Sample {
  const { element, app } = mount(component, { source: encodeURIComponent(source), engine });
  const input = element.querySelector('textarea')!;
  const drawing = (): Element => element.querySelector('.ds-svg')!;
  return {
    root: element,
    input,
    drawing,
    titles: () => [...drawing().querySelectorAll('.node > title, .edge > title')].map((title) => title.textContent!),
    messages: () => element.querySelector('[role=status]')!.textContent!,
    resetButton: () => element.querySelector('button'),
    type: async (text) => {
      input.value = text;
      input.dispatchEvent(new Event('input'));
      await vi.advanceTimersByTimeAsync(RENDER_DELAY_MS);
    },
    remove: () => app.unmount(),
  };
}

/** Everything on the page comes near, and dot-engine is loaded and has drawn it. */
async function drawAll(): Promise<void> {
  comeNear();
  await import('../.vitepress/theme/dot-tools.ts');
  await vi.advanceTimersByTimeAsync(0);
  await nextTick();
}

async function started(source = TEXT): Promise<Sample> {
  const sample = sampleOf(source);
  await drawAll();
  return sample;
}

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
  useFakeObserver();
  vi.spyOn(console, 'warn').mockImplementation(() => {});
  vi.spyOn(console, 'error').mockImplementation(() => {});
});
afterEach(() => {
  Object.assign(highlighter, { fails: false, breaksOn: '' });
  vi.doUnmock(TOOLS);
  vi.useRealTimers();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe('a live sample', () => {
  it('is drawn only when it comes near the window, and once', async () => {
    const sample = sampleOf(TEXT);
    FakeObserver.all[0]!.report(false);
    await nextTick();
    expect(sample.titles()).toEqual([]);
    expect(FakeObserver.all[0]!.options.rootMargin).toBe('200px');

    await drawAll();
    expect(sample.titles()).toEqual(['first', 'second', 'first->second']);
    expect(FakeObserver.all[0]!.watched.size).toBe(0);
  });

  it('is not drawn again when it comes near again', async () => {
    const sample = await started();
    const before = sample.drawing().firstElementChild;
    FakeObserver.all[0]!.report(true);
    await nextTick();
    expect(sample.drawing().firstElementChild).toBe(before);
  });

  it('starts with what was typed before it was drawn', async () => {
    const sample = sampleOf(TEXT);
    await sample.type('digraph { third }');
    expect(sample.titles()).toEqual([]);
    await drawAll();
    expect(sample.titles()).toEqual(['third']);
  });

  it('is drawn with its engine', async () => {
    const [byDot, byCirco] = [sampleOf('graph { a -- b -- c -- a }'), sampleOf('graph { a -- b -- c -- a }', 'circo')];
    await drawAll();
    expect(byCirco.titles().sort()).toEqual(byDot.titles().sort());
    const size = (sample: Sample): string | null => sample.drawing().querySelector('svg')!.getAttribute('viewBox');
    expect(size(byCirco)).not.toBe(size(byDot));
  });

  it('follows the text after a moment', async () => {
    const sample = await started();
    sample.input.value = 'digraph { third }';
    sample.input.dispatchEvent(new Event('input'));
    await vi.advanceTimersByTimeAsync(RENDER_DELAY_MS - 1);
    expect(sample.titles()).toContain('first');
    await vi.advanceTimersByTimeAsync(1);
    expect(sample.titles()).toEqual(['third']);
  });

  it('goes back to the first text, and to the editor', async () => {
    const sample = await started();
    expect(sample.resetButton()).toBeNull();
    await sample.type('digraph { third }');
    expect(sample.resetButton()!.textContent!.trim()).toBe('Rexet');

    sample.resetButton()!.click();
    await vi.advanceTimersByTimeAsync(RENDER_DELAY_MS);
    expect(sample.input.value).toBe(TEXT);
    expect(sample.titles()).toEqual(['first', 'second', 'first->second']);
    expect(sample.resetButton()).toBeNull();
    expect(document.activeElement).toBe(sample.input);
  });

  it('keeps the last drawing, dimmed, when the text cannot be drawn, and says why', async () => {
    const sample = await started();
    await sample.type('digraph { first -> }');
    expect(sample.titles()).toEqual(['first', 'second', 'first->second']);
    expect(sample.drawing().classList.contains('old')).toBe(true);
    expect(sample.messages()).toContain(EN_COMPONENTS.renderFailed);
    expect(sample.messages()).toContain('syntax error in line 1');
    expect(sample.messages()).toContain(EN_COMPONENTS.oldDrawing);

    await sample.type(TEXT);
    expect(sample.drawing().classList.contains('old')).toBe(false);
    expect(sample.messages()).toBe('');
  });

  it('has no older drawing to speak of when its first text cannot be drawn', async () => {
    const sample = await started('digraph { first -> }');
    expect(sample.titles()).toEqual([]);
    expect(sample.messages()).toContain(EN_COMPONENTS.renderFailed);
    expect(sample.messages()).not.toContain(EN_COMPONENTS.oldDrawing);
  });

  it('is drawn again with another engine', async () => {
    const props = reactive({ source: encodeURIComponent('graph { a -- b -- c -- a }'), engine: 'dot' });
    const { element } = mount({ render: () => h(DotSample, props) });
    await drawAll();
    const size = (): string | null => element.querySelector('.ds-svg svg')!.getAttribute('viewBox');
    const before = size();
    props.engine = 'circo';
    await nextTick();
    await vi.advanceTimersByTimeAsync(RENDER_DELAY_MS);
    expect(size()).not.toBe(before);
  });

  it('has no link that runs a script', async () => {
    const sample = await started('digraph { a [URL="javascript:alert(1)"]; b [URL="https://example.com/"] }');
    expect(sample.titles()).toEqual(['a', 'b']);
    expect(sample.drawing().innerHTML).not.toContain('javascript:');
    expect(sample.drawing().innerHTML).toContain('https://example.com/');
  });

  it('shows a warning only after the reader changed something', async () => {
    const sample = await started('digraph { a [shape=bx] }');
    expect(sample.messages()).toBe('');
    await sample.type('digraph { b [shape=bx] }');
    expect(sample.messages()).toContain(EN_COMPONENTS.drawnWithWarnings);
    expect(sample.messages()).toContain('unknown shape bx');
    expect(sample.messages()).not.toContain(EN_COMPONENTS.oldDrawing);
  });

  it('has names for screen readers', () => {
    const sample = sampleOf(TEXT);
    expect(sample.input.getAttribute('aria-label')).toBe(EN_COMPONENTS.dotSource);
    expect(sample.drawing().getAttribute('aria-label')).toBe(EN_COMPONENTS.renderedSvg);
  });

  it('has a text without JavaScript', async () => {
    const app = createSSRApp(DotSample, { source: encodeURIComponent('graph { "<b> & c" }'), engine: 'dot' });
    expect(await renderToString(app)).toMatch(/<textarea[^>]*>graph \{ &quot;&lt;b&gt; &amp; c&quot; \}<\/textarea>/);
  });

  it('draws nothing any more after it is removed', async () => {
    const sample = await started();
    const drawing = sample.drawing();
    sample.input.value = 'digraph { third }';
    sample.input.dispatchEvent(new Event('input'));
    await nextTick();
    sample.remove();
    expect(vi.getTimerCount()).toBe(0);
    await vi.advanceTimersByTimeAsync(RENDER_DELAY_MS);
    expect(drawing.innerHTML).not.toContain('third');
    expect(FakeObserver.all[0]!.watched.size).toBe(0);
  });

  it('is not watched any more when it is removed before it came near', () => {
    const sample = sampleOf(TEXT);
    expect(FakeObserver.all[0]!.watched.size).toBe(1);
    sample.remove();
    expect(FakeObserver.all[0]!.watched.size).toBe(0);
  });

  it('is not drawn when it is removed while dot-engine is loading', async () => {
    const sample = sampleOf(TEXT);
    const drawing = sample.drawing();
    comeNear();
    sample.remove();
    await drawAll();
    expect(drawing.innerHTML).toBe('');
  });

  it('says that dot-engine could not be loaded, and tries again after a change', async () => {
    vi.resetModules();
    vi.doMock(TOOLS, () => { throw new Error('no such file'); });
    const fresh = await import('../.vitepress/theme/DotSample.vue');
    const sample = sampleOf(TEXT, 'dot', fresh.default);
    comeNear();
    await vi.waitFor(() => expect(sample.messages()).toContain(EN_COMPONENTS.loadFailed));
    expect(sample.titles()).toEqual([]);
    expect(vi.mocked(console.error).mock.calls[0]![0]).toBe('dot-engine could not be loaded');

    vi.doUnmock(TOOLS);
    await sample.type('digraph { third }');
    await vi.waitFor(() => expect(sample.titles()).toEqual(['third']));
    expect(sample.messages()).toBe('');
  });
});

describe('two samples on a page', () => {
  it('share no id, and each uses its own', async () => {
    // One app with both, as on a page: Vue numbers the samples within an app.
    const props = { source: encodeURIComponent(TEXT), engine: 'dot' };
    const { element } = mount({ render: () => [h(DotSample, props), h(DotSample, props)] });
    await drawAll();
    const ids = [...element.querySelectorAll('[id]')].map(({ id }) => id);
    expect(ids.length).toBeGreaterThan(4);
    expect(new Set(ids).size).toBe(ids.length);
  });
});

describe('the highlighting', () => {
  const overlay = (sample: Sample): Element => sample.root.querySelector('.ds-highlight')!;

  it('is painted behind the text, follows it, and scrolls with it', async () => {
    const sample = await started();
    await vi.waitFor(() => expect(sample.input.classList.contains('overlaid')).toBe(true));
    expect(overlay(sample).textContent!.trim()).toBe(TEXT);
    await sample.type('digraph { third }');
    expect(overlay(sample).textContent!.trim()).toBe('digraph { third }');

    sample.input.scrollTop = 7;
    sample.input.scrollLeft = 5;
    sample.input.dispatchEvent(new Event('scroll'));
    expect([overlay(sample).scrollTop, overlay(sample).scrollLeft]).toEqual([7, 5]);
  });

  it('starts where the reader has scrolled to', async () => {
    const sample = sampleOf(TEXT);
    sample.input.scrollTop = 9;
    comeNear();
    await vi.waitFor(() => expect(sample.input.classList.contains('overlaid')).toBe(true));
    await nextTick();
    expect(overlay(sample).scrollTop).toBe(9);
  });

  it('is not needed: without it the text stays visible, and the console says why', async () => {
    highlighter.fails = true;
    vi.resetModules();
    const fresh = await import('../.vitepress/theme/DotSample.vue');
    const asked = highlighter.asked;
    const sample = sampleOf(TEXT, 'dot', fresh.default);
    comeNear();
    await vi.waitFor(() => expect(console.warn).toHaveBeenCalled());
    expect(vi.mocked(console.warn).mock.calls).toEqual([
      ['The highlighting of DOT text is not available', new Error('no highlighter')],
    ]);
    await sample.type('digraph { third }');
    expect(sample.titles()).toEqual(['third']);
    expect(sample.input.classList.contains('overlaid')).toBe(false);

    // The next sample asks again.
    highlighter.fails = false;
    const next = sampleOf(TEXT, 'dot', fresh.default);
    comeNear();
    await vi.waitFor(() => expect(next.input.classList.contains('overlaid')).toBe(true));
    expect(highlighter.asked).toBe(asked + 2);
  });

  it('goes away when it fails later, and the drawing still follows the text', async () => {
    const sample = await started();
    await vi.waitFor(() => expect(sample.input.classList.contains('overlaid')).toBe(true));
    highlighter.breaksOn = 'third';
    await sample.type('digraph { third }');
    expect(sample.titles()).toEqual(['third']);
    expect(sample.input.classList.contains('overlaid')).toBe(false);
    expect(overlay(sample).innerHTML).toBe('');
  });
});
