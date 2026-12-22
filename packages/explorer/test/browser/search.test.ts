import type { Page } from 'playwright';
import { expect } from 'vitest';
import { browserTests, goToMatch, openGraph, searchFor } from '../helpers/browser.js';

const test = browserTests();
const GRAPH = `graph {
  web [pos="0,0", HOST="a.example"]; db [pos="50,80", HOST="b.example"]; other [pos="100,0", note="a.example"];
  web -- db
}`;

const rows = (page: Page) => page.locator('#stage li').allTextContents();
const isHidden = (page: Page, selector: string) => page.locator(`#stage ${selector}`).isHidden();
const DETAILS = 'section[aria-label="Details"]';
const focused = (page: Page) => page.evaluate(() => document.activeElement?.getAttribute('aria-label') ?? '');

async function tabTo(page: Page, label: RegExp): Promise<void> {
  const seen: string[] = [];
  while (seen.length < 12) {
    const current = await focused(page);
    if (label.test(current)) return;
    seen.push(current);
    await page.keyboard.press('Tab');
  }
  throw new Error(`Tab never reached ${label}, only: ${seen.join(', ')}`);
}

test('can be used with the keyboard alone', async ({ page }) => {
  await openGraph(page, GRAPH);
  await tabTo(page, /^Graph\./);
  await page.keyboard.press('Control+f');
  expect(await focused(page)).toBe('Search nodes');
  await page.keyboard.type('HOST=example');
  // The list shows the matches for each letter on the way: only "other" for the first one.
  await expect.poll(() => rows(page)).toEqual(['web', 'db']);
  await goToMatch(page, 'web');
  await goToMatch(page, 'db');
  await page.keyboard.press('Shift+Enter');
  await page.locator('#stage h2', { hasText: 'web' }).waitFor();

  await tabTo(page, /^Details$/);
  expect(await page.locator(`#stage ${DETAILS} dd`).allTextContents()).toEqual(['0,0', 'a.example']);
  await page.keyboard.press('Escape');
  expect(await isHidden(page, DETAILS)).toBe(true);
  expect(await focused(page)).toMatch(/^Graph\./);
  await page.keyboard.press('Escape');
  expect(await isHidden(page, '[role="search"]')).toBe(true);
});

test('finds plain text in names and values, and repeats the search when the file is reopened', async ({ page }) => {
  await openGraph(page, GRAPH);
  await searchFor(page, 'A.EXAMPLE');
  expect(await rows(page)).toEqual(['web', 'other']);
  await goToMatch(page, 'web');
  await openGraph(page, GRAPH.replace('web --', 'extra [pos="9,9", HOST="a.example"]; web --'));
  await page.locator('#stage li', { hasText: 'extra' }).waitFor();
  expect(await rows(page)).toEqual(['web', 'other', 'extra']);
  expect(await isHidden(page, DETAILS)).toBe(true);
});

test('shows markup from the file as text in the list and the details', async ({ page }) => {
  const markup = '<img src=x onerror=alert(1)>';
  await openGraph(page, `graph { "${markup}" [pos="0,0", URL="javascript:alert(1)", label=<<b>bold</b>>] }`);
  await searchFor(page, 'img');
  await goToMatch(page, markup);
  expect(await rows(page)).toEqual([markup]);
  expect(await page.locator(`#stage ${DETAILS} dd`).allTextContents()).toEqual(
    expect.arrayContaining(['javascript:alert(1)', '<b>bold</b>']));
  expect(await page.locator('#stage :is(img, a, b, script)').count()).toBe(0);
});
