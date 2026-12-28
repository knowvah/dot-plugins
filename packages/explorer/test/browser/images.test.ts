import type { Page } from 'playwright';
import { PNG } from 'pngjs';
import { expect, vi } from 'vitest';
import { browserTests, goToMatch, openGraph, searchFor } from '../helpers/browser.js';
import { dataUri, pngHeader, pngOf, svgOf } from '../helpers/images.js';

const test = browserTests();
const OUTSIDE = 'https://outside.test/a.png';

const svgUri = (content: string) => dataUri('image/svg+xml', Buffer.from(svgOf(content)));
/** Everything in it that could load something, and a script. The fill is drawn last. */
const NOSY = svgUri(`<style>@import url(${OUTSIDE}); rect { background: url(${OUTSIDE}) }</style><script>fetch('${OUTSIDE}')</script>
  <image href="${OUTSIDE}" width="9" height="9"/><use href="${OUTSIDE}#a"/><foreignObject width="9" height="9"><img xmlns="http://www.w3.org/1999/xhtml" src="${OUTSIDE}"/></foreignObject>
  <rect width="20" height="10" fill="#00f"/>`);

const node = (name: string, x: number, steps: string) => `${name} [pos="${x},0", width=1, height=1, _draw_="${steps}"];`;
const step = (x: number, name: string) => `I ${x - 30} -30 60 60 ${name.length} -${name} `;

/**
 * How many pixels of the exact drawing are red, green and blue. From a screenshot, because Chrome does not let a page
 * read a canvas with such an SVG on it.
 */
async function colors(page: Page) {
  const { data } = PNG.sync.read(await page.locator('#stage canvas[data-layer="exact"]').screenshot());
  const count = [0, 0, 0];
  for (let i = 0; i < data.length; i += 4) {
    const lit = [0, 1, 2].filter((part) => data[i + part]! > 200);
    if (lit.length === 1) count[lit[0]!]!++;
  }
  return { red: count[0]!, green: count[1]!, blue: count[2]! };
}

test('draws embedded images, also in Focus, and loads nothing else', async ({ page }) => {
  const requests: string[] = [];
  page.on('request', (request) => requests.push(request.url()));
  await openGraph(page, `graph {
    graph [_image_0_="${dataUri('image/png', pngOf(8, 8, [255, 0, 0, 255]))}", _image_1_="${NOSY}", _image_2_="${dataUri('image/png', pngHeader(64, 64))}",
      _image_3_="${OUTSIDE}", _image_4_="${svgUri('<rect')}"];
    ${node('png', 0, step(0, '_image_0_'))} ${node('nosy', 100, step(100, '_image_1_'))}
    ${node('broken', 200, `${step(200, '_image_2_')}${step(200, '_image_4_')}C 7 -#00ff00 P 4 170 -30 230 -30 230 30 170 30 `)}
    ${node('url', 300, step(300, OUTSIDE) + step(300, '_image_3_') + step(300, '/etc/a.png') + step(300, 'file:///etc/a.png'))}
    png -- nosy -- broken -- url }`);
  await vi.waitFor(async () => {
    const { red, green, blue } = await colors(page);
    expect(Math.min(red, green, blue)).toBeGreaterThan(1_000);
  }, { timeout: 10_000 });

  await searchFor(page, 'png');
  await goToMatch(page, 'png');
  await page.click('#stage button[aria-pressed="false"]');
  await page.locator('#stage button[aria-pressed="true"]').waitFor();
  await vi.waitFor(async () => {
    const { red, blue } = await colors(page);
    expect(Math.min(red, blue)).toBeGreaterThan(500);
  }, { timeout: 10_000 });
  expect(requests.filter((url) => !url.startsWith('blob:'))).toEqual([]);
});
