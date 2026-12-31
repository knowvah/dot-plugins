// SPDX-License-Identifier: EPL-2.0
/**
 * The texts of the site's own components: the live sample, the box with its messages,
 * and the banner above a page whose translation is out of date.
 *
 * The components import this in the browser, so it imports nothing from Node. The texts of
 * a language are in its module, `.vitepress/locales/<prefix>.ts`; `config.ts` passes them to
 * the browser as `themeConfig.componentsByLang`.
 *
 * A page that names a control ("Reset") uses the word that the control shows. The
 * translation lint checks it.
 */
import type { DefaultTheme } from 'vitepress';

/** The configuration of the default theme, and what the site's own components read. */
export interface SiteThemeConfig extends DefaultTheme.Config {
  componentsByLang?: Readonly<Record<string, ComponentStrings>>;
}

export interface ComponentStrings {
  /** The name of a live sample's editor, for screen readers. */
  dotSource: string;
  /** The name of a live sample's drawing, for screen readers. */
  renderedSvg: string;
  /** Above the messages when the text cannot be drawn. */
  renderFailed: string;
  /** Above the messages when the text is drawn, but with warnings. */
  drawnWithWarnings: string;
  /** Below the messages: the drawing beside the text is an older one. */
  oldDrawing: string;
  /** When a live sample, or dot-engine for it, could not be loaded. */
  loadFailed: string;
  /** The button of a live sample that brings the first text back. */
  reset: string;
  /** The banner above a page whose English page has changed. */
  staleNotice: string;
  /** The banner's link to the English page. */
  staleLink: string;
}

export const EN_COMPONENTS: ComponentStrings = {
  dotSource: 'DOT source',
  renderedSvg: 'Rendered SVG',
  renderFailed: 'Render failed',
  drawnWithWarnings: 'Drawn, with warnings',
  oldDrawing: 'The drawing is the last one that worked.',
  loadFailed: 'This live sample could not be loaded. Check your connection, and load the page again.',
  reset: 'Reset',
  staleNotice: 'The English version of this page has changed since it was translated.',
  staleLink: 'Read the current English page',
};

/** The texts for `lang`, such as `es-ES`; the English ones if the table does not have it. */
export function pickStrings(
  lang: string,
  byLang: Readonly<Record<string, ComponentStrings>> | undefined,
): ComponentStrings {
  return byLang?.[lang] ?? EN_COMPONENTS;
}
