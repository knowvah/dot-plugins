// SPDX-License-Identifier: EPL-2.0
/** The look of the site: VitePress's default theme, the colours of Knowvah, and our components. */
import { h } from 'vue';
import type { Theme } from 'vitepress';
import DefaultTheme from 'vitepress/theme';
// `config.ts` replaces this with `plain.css` when the private theme is not installed.
import '@knowvah/theme/vitepress';
import '@knowvah/vitepress-plugin-dot/style.css';
import './custom.css';
import { liveSample } from './live-sample.ts';
import StaleBanner from './StaleBanner.vue';

export default {
  extends: DefaultTheme,
  // The start page has no place called `doc-before`.
  Layout: () =>
    h(DefaultTheme.Layout, null, { 'doc-before': () => h(StaleBanner), 'home-hero-before': () => h(StaleBanner) }),
  enhanceApp({ app }) {
    // In a chunk of its own: only a page with a live sample loads it. dot-engine is in another
    // one, which is loaded when the sample comes near the window (use-dot-editor.ts).
    app.component('DotSample', liveSample(() => import('./DotSample.vue')));
  },
} satisfies Theme;
