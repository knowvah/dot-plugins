import { expect, it } from 'vitest';
import { cssFont } from '../src/logic/font.js';
import { FONT_FLAG } from '../src/logic/xdot.js';

it.each([
  ['Times-Roman', '14px Times,serif'],
  ['Times-BoldItalic', 'italic bold 14px Times,serif'],
  ['Helvetica', '14px Helvetica,sans-serif'],
  ['Helvetica-Narrow-Bold', 'bold condensed 14px Helvetica,sans-serif'],
  ['Courier-Oblique', 'italic 14px Courier,monospace'],
  ['AvantGarde-DemiOblique', 'italic 14px "URW Gothic L",sans-serif'],
  ['Symbol', '14px Symbol,fantasy'],
  // Not PostScript names, so they are used as they are.
  ['Times', '14px "Times"'],
  ['Arial-Bold', '14px "Arial-Bold"'],
  ['Helvetica-Neue', '14px "Helvetica-Neue"'],
  ['Arial, sans-serif', '14px "Arial",sans-serif'],
  ['', '14px serif'],
])('uses the font the preview uses for %s', (name, font) => {
  expect(cssFont(name, 14, 0)).toBe(font);
});

it('adds the styles of the text', () => {
  expect(cssFont('Arial', 9.5, FONT_FLAG.bold | FONT_FLAG.italic | FONT_FLAG.underline)).toBe('italic bold 9.5px "Arial"');
});

it('cannot be made to say anything but a font name', () => {
  expect(cssFont('a"; b\\\n, \'c\'', 14, 0)).toBe('14px "a; b","c"');
});
