import MarkdownIt from 'markdown-it';
import { expect, it } from 'vitest';
import withDotDefault, { withDot } from './index.js';

const FENCE = '```dot\ngraph { a -- b }\n```';

function render(config: ReturnType<typeof withDot>, source: string): string {
  const md = new MarkdownIt();
  config.markdown!.config!(md);
  return md.render(source);
}

it('draws DOT fences, and leaves the rest of the config alone', () => {
  const config = { title: 'Docs', markdown: { lineNumbers: true } };
  expect(withDot(config)).toBe(config);
  expect(config).toMatchObject({ title: 'Docs', markdown: { lineNumbers: true } });
  expect(render(config, FENCE)).toContain('<svg');
  expect(render(config, '```js\nlet a\n```')).toContain('<code class="language-js">');
});

it('works without a markdown section, passes its options on, and is the default export', () => {
  expect(withDotDefault).toBe(withDot);
  expect(render(withDot({}, { wrapperClass: 'mine' }), FENCE)).toContain('<div class="mine">');
});

it('still runs the hook that was there', () => {
  const seen: unknown[] = [];
  const config = withDot({ markdown: { config: (md: unknown) => void seen.push(md) } });
  render(config, FENCE);
  expect(seen).toEqual([expect.any(MarkdownIt)]);
});
