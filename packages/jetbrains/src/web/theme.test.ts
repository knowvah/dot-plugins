// @vitest-environment jsdom
import { expect, it } from 'vitest';
import type { ThemeColors } from './protocol.js';
import { applyTheme } from './theme.js';

it('sets each colour and the font as a variable on the element', () => {
  const colors: ThemeColors = {
    foreground: '#bbbbbb', background: '#2b2b2b', error: '#ff5555', errorBackground: 'rgba(255, 85, 85, 0.1)', errorBorder: '#aa3333',
    fontFamily: '"JetBrains Mono", monospace',
  };
  const root = document.createElement('div');

  applyTheme(root, colors);

  expect(Object.fromEntries([...root.style].map((name) => [name, root.style.getPropertyValue(name)]))).toEqual({
    '--dot-foreground': '#bbbbbb',
    '--dot-background': '#2b2b2b',
    '--dot-error': '#ff5555',
    '--dot-error-background': 'rgba(255, 85, 85, 0.1)',
    '--dot-error-border': '#aa3333',
    '--dot-font-family': '"JetBrains Mono", monospace',
  });
});
