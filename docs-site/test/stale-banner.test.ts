// SPDX-License-Identifier: EPL-2.0
// @vitest-environment jsdom
/** The banner above a translated page whose English page has changed. */
import { join } from 'node:path';
import { ref } from 'vue';
import { describe, expect, it, vi } from 'vitest';
import StaleBanner from '../.vitepress/theme/StaleBanner.vue';
import { listIn } from '../.vitepress/theme/stale-pages.ts';
import { EN_COMPONENTS } from '../.vitepress/theme/strings.ts';
import { HASHES_FILE } from '../scripts/i18n-status.mts';
import { readRepo } from './helpers/files.ts';
import { mount } from './helpers/mount.ts';

const page = ref({ relativePath: '' });
vi.mock('../.vitepress/theme/stale-pages.ts', async (original) => ({
  ...(await original<object>()),
  STALE_PAGES: { 'xx/examples.md': '/examples' },
}));
vi.mock('vitepress', () => ({
  useData: () => ({
    page,
    lang: ref('xx-XX'),
    theme: ref({ componentsByLang: { 'xx-XX': { ...EN_COMPONENTS, staleNotice: 'Oxd page.', staleLink: 'Xead' } } }),
  }),
  withBase: (path: string) => `/base${path}`,
}));

const bannerOn = (relativePath: string): Element | null => {
  page.value = { relativePath };
  return mount(StaleBanner).element.querySelector('.stale-banner');
};

describe('the banner', () => {
  it('says that the page is out of date, and links to the English page', () => {
    const banner = bannerOn('xx/examples.md')!;
    expect(banner.textContent!.replace(/\s+/g, ' ').trim()).toBe('Oxd page. Xead');
    expect(banner.querySelector('a')!.getAttribute('href')).toBe('/base/examples');
  });

  it('is not on other pages', () => {
    expect(bannerOn('xx/index.md')).toBeNull();
    expect(bannerOn('examples.md')).toBeNull();
  });
});

describe('the list of pages', () => {
  it('is read where the script writes it', () => {
    const [, path] = /glob<PageList>\('([^']+)'/.exec(readRepo('docs-site/.vitepress/theme/stale-pages.ts'))!;
    expect(join('.vitepress/theme', path!)).toBe(HASHES_FILE);
  });

  it('is empty when no build has made it', () => {
    expect(listIn({})).toEqual({});
    expect(listIn({ '../i18n-hashes.json': { 'xx/index.md': '/' } })).toEqual({ 'xx/index.md': '/' });
  });
});
