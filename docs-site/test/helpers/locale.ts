/** A whole language for the tests: every text is its key with `xx` before it, except where a test needs to read it. */
import type { DocsLocale } from '../../.vitepress/locale.ts';
import { SAMPLE_TEXTS, type SampleWords } from '../../.vitepress/sample-words.ts';
import { EN_COMPONENTS } from '../../.vitepress/theme/strings.ts';
import { XX_WORDS } from './theme-words.ts';

const samples = Object.fromEntries(SAMPLE_TEXTS.map((text) => [text, `xx ${text}`])) as SampleWords;

export const XX_LOCALE: DocsLocale = {
  label: 'Xish',
  lang: 'xx-XX',
  description: 'Dxagrams.',
  ui: { home: 'Hoxe', gettingStarted: 'Stxrt', chooseAPlugin: 'Choxe', examples: 'Exemplex' },
  components: { ...EN_COMPONENTS, reset: 'Rexet' },
  vitepress: XX_WORDS,
  samples,
};

/** The texts that `locale` does not have, or that are empty: `components.reset`. */
export function missingTexts(locale: unknown, whole: object = XX_LOCALE, path = ''): string[] {
  const texts = (typeof locale === 'object' && locale !== null ? locale : {}) as Record<string, unknown>;
  return Object.entries(whole).flatMap(([key, value]: [string, unknown]) => {
    if (typeof value === 'object' && value !== null) return missingTexts(texts[key], value, `${path}${key}.`);
    return typeof texts[key] === 'string' && texts[key] !== '' ? [] : [path + key];
  });
}
