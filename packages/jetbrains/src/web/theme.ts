// SPDX-License-Identifier: MIT
/** The IDE's colours in a page: Kotlin sends them in a `theme` message, and the page's styles read them as variables. */
import type { ThemeColors } from './protocol.js';

const THEME_VARIABLES: Record<keyof ThemeColors, string> = {
  foreground: '--dot-foreground',
  background: '--dot-background',
  error: '--dot-error',
  errorBackground: '--dot-error-background',
  errorBorder: '--dot-error-border',
  fontFamily: '--dot-font-family',
};

/** Set through the element's style object, which a content policy without inline styles still allows. */
export function applyTheme(root: HTMLElement, colors: ThemeColors): void {
  for (const [name, variable] of Object.entries(THEME_VARIABLES)) {
    root.style.setProperty(variable, colors[name as keyof ThemeColors]);
  }
}
