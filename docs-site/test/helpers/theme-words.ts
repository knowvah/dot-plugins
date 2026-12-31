/** Words that no other text has, so that a test sees where each of them goes. */
import type { ThemeWords } from '../../.vitepress/theme-words.ts';

const KEYS: Record<keyof ThemeWords, true> = {
  previousPage: true, nextPage: true, onThisPage: true, appearance: true, toLight: true, toDark: true,
  menu: true, toTop: true, changeLanguage: true, skipToContent: true, search: true, showDetails: true,
  resetSearch: true, closeSearch: true, noResults: true, toSelect: true, toNavigate: true, toClose: true,
  enterKey: true, upKey: true, downKey: true, escapeKey: true, notFoundTitle: true, notFoundText: true,
  home: true, copyCode: true, tip: true, warning: true, permalinkTo: true,
};

export const XX_WORDS = Object.fromEntries(Object.keys(KEYS).map((key) => [key, `xx ${key}`])) as unknown as ThemeWords;
