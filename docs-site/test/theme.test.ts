// @vitest-environment jsdom
/** How the site's own components are put into VitePress's default theme. */
import { createApp, defineComponent, h, ref } from 'vue';
import { afterEach, describe, expect, it, vi } from 'vitest';
import theme from '../.vitepress/theme/index.ts';
import { liveSample } from '../.vitepress/theme/live-sample.ts';
import { EN_COMPONENTS } from '../.vitepress/theme/strings.ts';
import { mount } from './helpers/mount.ts';

vi.mock('vitepress/theme', () => ({
  default: {
    Layout: defineComponent({
      setup: (_, { slots }) => () =>
        ['doc-before', 'home-hero-before', 'doc-after'].map((name) => h('div', { id: name }, slots[name]?.())),
    }),
  },
}));
vi.mock('vitepress', () => ({ useData: () => ({ lang: ref('en-US'), theme: ref({}) }) }));
vi.mock('../.vitepress/theme/StaleBanner.vue', () => ({ default: { render: () => 'the banner' } }));
vi.mock('../.vitepress/theme/DotSample.vue', () => ({ __esModule: true, default: { render: () => 'a live sample' } }));

describe('the theme', () => {
  it('has the banner above a page, and above the start page', () => {
    const { element } = mount(theme.Layout);
    expect([...element.children].map(({ id, textContent }) => [id, textContent])).toEqual([
      ['doc-before', 'the banner'],
      ['home-hero-before', 'the banner'],
      ['doc-after', ''],
    ]);
  });

  it('loads the live sample when a page has one', async () => {
    const app = createApp({});
    theme.enhanceApp({ app } as Parameters<typeof theme.enhanceApp>[0]);
    const { element } = mount(app.component('DotSample')!);
    expect(element.textContent).toBe('');
    await vi.waitFor(() => expect(element.textContent).toBe('a live sample'));
  });
});

describe('a live sample that could not be loaded', () => {
  const PROPS = { source: encodeURIComponent('graph { "a b" }'), engine: 'dot' };
  afterEach(() => void vi.restoreAllMocks());

  it('is loaded at the second attempt', async () => {
    const load = vi.fn(async () => ({ render: () => 'a live sample' })).mockRejectedValueOnce(new Error('gone'));
    const { element } = mount(liveSample(load), PROPS);
    await vi.waitFor(() => expect(element.textContent).toBe('a live sample'));
    expect(load).toHaveBeenCalledTimes(2);
  });

  it('shows its text and says so, also in the console', async () => {
    const said = vi.spyOn(console, 'error').mockImplementation(() => {});
    const gone = new Error('gone');
    const load = vi.fn(() => Promise.reject(gone));
    const { element } = mount(liveSample(load), PROPS);
    await vi.waitFor(() => expect(element.querySelector('pre')?.textContent).toBe('graph { "a b" }'));
    expect(element.querySelector('p')!.textContent).toBe(EN_COMPONENTS.loadFailed);
    expect(load).toHaveBeenCalledTimes(2);
    expect(said.mock.calls).toContainEqual(['The live sample could not be loaded', gone]);
  });
});
