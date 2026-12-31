// SPDX-License-Identifier: EPL-2.0
/**
 * What a test can check of a translation without knowing the language: on every page of
 * every registered language, and on pages with one mistake each.
 */
import { existsSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { LOCALES } from '../.vitepress/i18n.ts';
import { markdownPages, PAGES_ROOT } from '../.vitepress/pages.ts';
import { EN_COMPONENTS, type ComponentStrings } from '../.vitepress/theme/strings.ts';
import { FIXTURES, SITE } from './helpers/files.ts';
import { checkCode, checkControls, CHECKS, internalLinks, lintPage, parsePage, type Violation } from './helpers/lint.ts';

const FIXTURE = join(FIXTURES, 'lint/pages');

describe('the pages of the registered languages', () => {
  const prefixes = Object.keys(LOCALES).sort();

  it(`were read: ${prefixes.length} languages`, () => {
    const folder = join(SITE, '.vitepress/locales');
    const modules = existsSync(folder) ? readdirSync(folder).filter((file) => file.endsWith('.ts')).sort() : [];
    expect(prefixes.map((prefix) => `${prefix}.ts`)).toEqual(modules);
  });

  // Code review: the LOCALES-to-lintPage loop has never run with a language. Revisit when the
  // first one is registered (#125).
  for (const prefix of prefixes) {
    for (const page of markdownPages(join(PAGES_ROOT, prefix))) {
      const found = lintPage(PAGES_ROOT, prefix, page, LOCALES[prefix]!.components);
      it.each(CHECKS)(`${prefix}/${page}: %s`, (check) => {
        expect(found.filter((violation) => violation.check === check)).toEqual([]);
      });
    }
  }
});

describe('a planted mistake', () => {
  const XX: ComponentStrings = { ...EN_COMPONENTS, reset: 'Rexet' };
  const lint = (page: string): Violation[] => lintPage(FIXTURE, 'xx', page, XX, ['Demo']);

  it.each([
    ['fence.md', 'code', 'block 1 (dot sample) differs from the English one'],
    ['link.md', 'links', '/guide/clean does not start with /xx/'],
    ['hero.md', 'links', '/guide/clean does not start with /xx/'],
    ['hash.md', 'sourceHash', 'there is none'],
    ['hash-form.md', 'sourceHash', 'it is not 64 hexadecimal digits in lower case'],
    ['tag.md', 'tags', '<Demo> is there 0 times, in English 1 times'],
    ['anchor.md', 'anchors', 'no heading has {#second}'],
    ['include.md', 'includes', 'an @include is left'],
    ['gone.md', 'page', 'there is no English page'],
  ] as const)('in %s is reported once', (name, check, message) => {
    expect(lint(`guide/${name}`)).toEqual([{ check, file: `xx/guide/${name}`, message }]);
  });

  it('in the name of a control is reported', () => {
    expect(lint('guide/control.md')).toEqual([
      { check: 'controls', file: 'xx/guide/control.md', message: '"Rexet" is missing (reset)' },
      { check: 'controls', file: 'xx/guide/control.md', message: '"Reset" is left in English (reset)' },
    ]);
  });

  it('is on every page but the clean one', () => {
    const pages = markdownPages(join(FIXTURE, 'xx'));
    expect(pages.filter((page) => lint(page).length === 0)).toEqual(['guide/clean.md']);
  });

  it('in the number or the kind of blocks is reported', () => {
    const en = parsePage('```dot\na\n```\n\n```ts\nb\n```\n');
    expect(checkCode(en, parsePage('```dot\na\n```\n'))).toEqual([{ check: 'code', message: '1 blocks, in English 2' }]);
    expect(checkCode(en, parsePage('```dot\na\n```\n\n```js\nb\n```\n'))).toEqual([
      { check: 'code', message: 'block 2 (ts) differs from the English one' },
    ]);
  });
});

describe('the names of controls', () => {
  const sample = '```dot sample\ngraph {}\n```\n';
  const check = (en: string, tr: string, reset: string): string[] =>
    checkControls(parsePage(en), parsePage(tr), { ...EN_COMPONENTS, reset }).map(({ message }) => message);

  it('are ordinary words on a page without a live sample', () => {
    expect(check('Reset the counter.', 'Xeset the counter.', 'Rexet')).toEqual([]);
  });

  it('may contain the English name', () => {
    expect(check(`${sample}Press Reset.`, `${sample}Press Full-Reset.`, 'Full-Reset')).toEqual([]);
    expect(check(`${sample}Press Reset.`, `${sample}Full-Reset or Reset.`, 'Full-Reset')).toEqual([
      '"Reset" is left in English (reset)',
    ]);
  });

  it.each([
    ['Japanese', 'リセット', 'リセットボタンを押します。'],
    ['Korean', '리셋', '리셋을 누르세요.'],
    ['Chinese', '重置', '请点击重置按钮。'],
  ])('may touch the next word in %s', (_language, shown, text) => {
    expect(check(`${sample}Press Reset.`, `${sample}${text}`, shown)).toEqual([]);
    expect(check(`${sample}Press Reset.`, `${sample}${text} Resetボタン`, shown)).toEqual([
      '"Reset" is left in English (reset)',
    ]);
  });

  it('are whole words elsewhere', () => {
    expect(check(`${sample}Press Reset.`, `${sample}Press Rexeting.`, 'Rexet')).toEqual(['"Rexet" is missing (reset)']);
  });
});

describe('a page', () => {
  it('has one block where four backticks enclose three, and knows ~~~', () => {
    expect(parsePage('````md\n```x\ny\n```\n````\n\n~~~ts\nlet a;\n~~~\n').fences).toEqual([
      { info: 'md', body: '```x\ny\n```' },
      { info: 'ts', body: 'let a;' },
    ]);
  });

  it('has a block that does not end, or that is empty', () => {
    expect(parsePage('```\n```\n\n```dot\na').fences).toEqual([
      { info: '', body: '' },
      { info: 'dot', body: 'a' },
    ]);
  });

  it('has links in Markdown, HTML and its front matter, but none in code or to other sites', () => {
    const page = parsePage(
      '---\nhero:\n  actions:\n    - link: /front\n---\n[a](/x/y#z) <a href="/p?q=1">b</a> `[c](/code)` ' +
        '[d](https://e.com) [e](//cdn/x)\n```\n[f](/fence)\n```\n',
    );
    expect(internalLinks(page)).toEqual(['/x/y#z', '/p?q=1', '/front']);
  });

  it('has links with a reference, without quotes, in a picture, and in a list of the front matter', () => {
    const page = parsePage(
      '---\nhero:\n  actions: [{ link: /flow }, { link: "https://e.com" }]\n---\n[a][r] ![b](/pic.svg) <a href=/bare>c</a>\n\n[r]: /reference\n',
    );
    expect(internalLinks(page)).toEqual(['/reference', '/pic.svg', '/bare', '/flow']);
  });

  it('has the fixed anchors of its headings, but none in code or made from the words', () => {
    const page = parsePage('---\na: 1\n---\n# One\n\n## Two {#two}\n\n```md\n## Code {#code}\n```\n\n### Three {#t-3}\n');
    expect(page.anchors).toEqual(['two', 't-3']);
  });

  it('has a link between two lone backticks', () => {
    expect(internalLinks(parsePage('A ` here.\n\n[a](/a)\n\nAnd ` there.\n'))).toEqual(['/a']);
  });

  it.each([
    ['a list', '- ```sh\n  ls\n  ```\n\n[a](/a)\n'],
    ['a numbered list', '1. ```sh\n   ls\n   ```\n\n[a](/a)\n'],
    ['a quote', '> ```sh\n> ls\n> ```\n\n[a](/a)\n'],
  ])('has a block in %s, and what comes after it', (_what, markdown) => {
    const page = parsePage(markdown);
    expect(page.fences).toEqual([{ info: 'sh', body: 'ls' }]);
    expect(internalLinks(page)).toEqual(['/a']);
  });
});
