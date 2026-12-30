// @vitest-environment jsdom
/** Links in the drawing of a live sample. */
import { describe, expect, it } from 'vitest';
import { withoutScriptLinks } from '../.vitepress/theme/safe-svg.ts';

const linkTo = (address: string): string => `<svg><a xlink:href="${address}" class="x"><text>a &amp; b</text></a></svg>`;

describe('a link in a drawing', () => {
  it.each([
    'javascript:alert(1)', 'JavaScript:alert(1)', ' java\tscript:alert(1)', '&#106;avascript:alert(1)',
    'vbscript:x', 'data:text/html,x',
  ])('is taken out when it is %j', (address) => {
    expect(withoutScriptLinks(linkTo(address))).toBe('<svg><a class="x"><text>a &amp; b</text></a></svg>');
  });

  it('is taken out also without a namespace', () => {
    expect(withoutScriptLinks('<svg><a href="javascript:x"></a></svg>')).toBe('<svg><a></a></svg>');
  });

  it.each(['https://example.com/', '/examples', '#node1', 'javascript.html', 'data.html', 'data:image/png;base64,AA'])(
    'stays when it is %s, and the drawing stays as it is',
    (address) => {
      expect(withoutScriptLinks(linkTo(address))).toBe(linkTo(address));
    },
  );
});
