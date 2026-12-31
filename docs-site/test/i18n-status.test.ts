// SPDX-License-Identifier: EPL-2.0
/** The report on translated pages that are out of date, and the list that the banner reads. */
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { cpSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { hashSource, parseSourceHash } from '../.vitepress/source-hash.ts';
import { main as hashMain } from '../scripts/i18n-hash.mts';
import { HASHES_FILE, localeStatus, main as statusMain, siteStatus, stalePages } from '../scripts/i18n-status.mts';
import { FIXTURES, SITE as SITE_FOLDER, withTempDir } from './helpers/files.ts';

const SITE = join(FIXTURES, 'status');
const API = join(SITE, 'pages/guide/api.md');
const PREFIXES = ['ww', 'xx', 'yy', 'zz'];
const sha = (text: string): string => createHash('sha256').update(text).digest('hex');

const log = vi.spyOn(console, 'log');
beforeEach(() => void log.mockReset().mockImplementation(() => {}));
afterEach(() => void (process.exitCode = undefined));
const printed = (): string => log.mock.calls.flat().join('\n');

describe('the hash of an English page', () => {
  it('is the SHA-256 of the file', () => {
    expect(hashSource(API)).toBe(sha('# API\n'));
  });

  it('is printed by the script', () => {
    hashMain([API]);
    expect(printed()).toBe(sha('# API\n'));
  });

  it('needs a page', () => {
    const said = vi.spyOn(console, 'error').mockImplementation(() => {});
    hashMain([]);
    expect(said.mock.calls).toEqual([['usage: i18n-hash.mts <English page>']]);
    expect(process.exitCode).toBe(2);
    said.mockRestore();
  });

  it('is read from the front matter only', () => {
    const hash = sha('x');
    expect(parseSourceHash(`---\ntitle: t\nsourceHash: ${hash}\n---\nbody`)).toBe(hash);
    expect(parseSourceHash(`# no front matter\nsourceHash: ${hash}`)).toBeUndefined();
    expect(parseSourceHash('---\ntitle: t\n---\n')).toBeUndefined();
  });

  it('is the same for a file with the line ends of Windows', () =>
    withTempDir((dir) => {
      const page = join(dir, 'api.md');
      writeFileSync(page, '# API\r\n\r\nText\r\n');
      expect(hashSource(page)).toBe(sha('# API\n\nText\n'));
    }));

  it('is printed when Node runs the file', () => {
    const { status, stdout, stderr } = spawnSync(process.execPath, ['scripts/i18n-hash.mts', API], {
      cwd: SITE_FOLDER, encoding: 'utf8',
    });
    expect({ status, stdout, stderr }).toEqual({ status: 0, stdout: `${sha('# API\n')}\n`, stderr: '' });
  });
});

describe('the status of a language', () => {
  it('sorts its pages', () => {
    expect(localeStatus(join(SITE, 'pages'), 'xx', PREFIXES)).toEqual({
      prefix: 'xx',
      missing: [],
      stale: ['guide/api.md'],
      noHash: ['guide/index.md'],
      orphaned: ['guide/gone.md'],
    });
    expect(localeStatus(join(SITE, 'pages'), 'yy', PREFIXES)).toMatchObject({
      missing: ['guide/api.md', 'guide/index.md', 'guide/overview.md'],
      noHash: ['index.md'],
    });
  });

  it('is given for each language with a folder or a module', () => {
    expect(siteStatus(SITE, PREFIXES).map(({ prefix, missing }) => [prefix, missing.length])).toEqual([
      ['xx', 0], ['yy', 3], ['zz', 4],
    ]);
  });

  it('changes when an English page changes', () =>
    withTempDir((dir) => {
      cpSync(SITE, dir, { recursive: true });
      const stale = (): string[] => localeStatus(join(dir, 'pages'), 'xx', PREFIXES).stale;
      expect(stale()).toEqual(['guide/api.md']);
      writeFileSync(join(dir, 'pages/guide/overview.md'), '# Overview, edited\n');
      expect(stale()).toEqual(['guide/api.md', 'guide/overview.md']);
    }));
});

describe('the script', () => {
  it('prints a report', () => {
    statusMain([], SITE, ['xx', 'yy']);
    expect(printed()).toBe(
      [
        'xx:',
        '  missing: 0',
        '  out of date: 1',
        '    - guide/api.md',
        '  without a sourceHash: 1',
        '    - guide/index.md',
        '  without an English page: 1',
        '    - guide/gone.md',
        'yy:',
        '  missing: 3',
        '    - guide/api.md',
        '    - guide/index.md',
        '    - guide/overview.md',
        '  out of date: 0',
        '  without a sourceHash: 1',
        '    - index.md',
        '  without an English page: 0',
      ].join('\n'),
    );
    expect(process.exitCode).toBeUndefined();
  });

  it('says that there are no languages', () => {
    statusMain([], SITE, ['ww']);
    expect(printed()).toBe('There are no translations yet.');
  });

  it('writes only the pages that are out of date for the banner, and prints the numbers', () =>
    withTempDir((dir) => {
      cpSync(SITE, dir, { recursive: true });
      statusMain(['--write-hashes'], dir, PREFIXES);
      expect(JSON.parse(readFileSync(join(dir, HASHES_FILE), 'utf8'))).toEqual({ 'xx/guide/api.md': '/guide/api' });
      expect(printed().split('\n')).toEqual([
        'i18n-status: xx: missing 0, out of date 1, without a sourceHash 1, without an English page 1',
        'i18n-status: yy: missing 3, out of date 0, without a sourceHash 1, without an English page 0',
        'i18n-status: zz: missing 4, out of date 0, without a sourceHash 0, without an English page 0',
      ]);
    }));

  it('gives the banner the address of the English page', () => {
    const status = { prefix: 'es', missing: [], stale: ['index.md', 'guide/index.md'], noHash: [], orphaned: [] };
    expect(stalePages([status])).toEqual({ 'es/index.md': '/', 'es/guide/index.md': '/guide/' });
  });
});
