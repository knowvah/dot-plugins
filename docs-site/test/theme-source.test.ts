/** The private theme, and the site without it. */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, relative } from 'node:path';
import { describe, expect, it, vi } from 'vitest';
import { copyLogo, LOGO_COPY, main } from '../scripts/copy-brand-assets.mts';
import { whenRun } from '../scripts/run.mts';
import {
  findTheme, installedTheme, LOGO_URL, REQUIRE_THEME_ENV, resolveFromSite, THEME_CSS,
} from '../.vitepress/theme-source.ts';
import { readRepo, REPO, withTempDir } from './helpers/files.ts';

const CSS_FILE = '/some/where/vitepress.css';
const SECRET_PATH = '/home/someone/node_modules/@knowvah/theme';

function failWith(code: string): (id: string) => string {
  return () => {
    throw Object.assign(new Error(`Cannot find module, looked in ${SECRET_PATH}`), { code });
  };
}
const missing = failWith('MODULE_NOT_FOUND');

/** The error that `run` throws. */
function errorOf(run: () => unknown): Error {
  try {
    run();
  } catch (error) {
    return error as Error;
  }
  throw new Error('nothing was thrown');
}

describe('findTheme', () => {
  it('gives the CSS of the theme when it is installed', () => {
    const resolve = vi.fn(() => CSS_FILE);
    expect(findTheme(resolve, { [REQUIRE_THEME_ENV]: '1' })).toEqual({ installed: true, css: CSS_FILE });
    expect(resolve).toHaveBeenCalledWith(THEME_CSS);
  });

  it('gives a warning when it is not', () => {
    expect(findTheme(missing, {})).toEqual({
      installed: false,
      warning: expect.stringContaining('built without the Knowvah look') as string,
    });
  });

  it('fails when it is not and must be, and names the package and the setting', () => {
    const { message } = errorOf(() => findTheme(missing, { [REQUIRE_THEME_ENV]: '1' }));
    expect(message).toContain('@knowvah/theme');
    expect(message).toContain('Manage Actions access');
    expect(message).toContain('pnpm install');
    expect(message).not.toContain(SECRET_PATH);
  });

  it('passes other errors on', () => {
    const broken = failWith('ERR_PACKAGE_PATH_NOT_EXPORTED');
    expect(errorOf(() => findTheme(broken, {}))).toMatchObject({ code: 'ERR_PACKAGE_PATH_NOT_EXPORTED' });
  });
});

describe('installedTheme', () => {
  it('agrees with what is installed here', () => {
    const { installed } = installedTheme({});
    let resolved = true;
    try {
      resolveFromSite(THEME_CSS);
    } catch {
      resolved = false;
    }
    expect(installed).toBe(resolved);
  });

  it('is required by the environment of the build', () => {
    vi.stubEnv(REQUIRE_THEME_ENV, '1');
    expect(errorOf(() => installedTheme(undefined, missing)).message).toContain(`${REQUIRE_THEME_ENV}=1 requires it`);
    vi.stubEnv(REQUIRE_THEME_ENV, '0');
    expect(installedTheme(undefined, missing).installed).toBe(false);
    vi.unstubAllEnvs();
  });
});

describe('copyLogo', () => {
  it('copies the logo of the theme byte for byte', () =>
    withTempDir((dir) => {
      const from = join(dir, 'theme.svg');
      const to = join(dir, 'public/logo.svg');
      writeFileSync(from, Buffer.from([60, 0, 255, 62]));
      expect(copyLogo(() => from, to)).toBe('copied');
      expect(readFileSync(to)).toEqual(readFileSync(from));
    }));

  it('puts it where the site looks for it, and git does not', () => {
    const path = relative(REPO, LOGO_COPY);
    expect(path).toBe(`docs-site/pages/public${LOGO_URL}`);
    expect(readRepo('.gitignore').split('\n')).toContain(path);
  });

  it('leaves no logo when there is no theme', () =>
    withTempDir((dir) => {
      const to = join(dir, 'public/logo.svg');
      mkdirSync(join(dir, 'public'));
      writeFileSync(to, 'an old copy');
      expect(copyLogo(missing, to)).toBe('no theme');
      expect(existsSync(to)).toBe(false);
      expect(copyLogo(missing, to)).toBe('no theme');
    }));

  it('says what it did, as a script', () =>
    withTempDir((dir) => {
      const said = vi.spyOn(console, 'log').mockImplementation(() => {});
      main(join(dir, 'logo.svg'));
      const { installed } = installedTheme({});
      expect(said.mock.calls).toEqual([[`copy-brand-assets: logo: ${installed ? 'copied' : 'no theme'}`]]);
      expect(existsSync(join(dir, 'logo.svg'))).toBe(installed);
      said.mockRestore();
    }));

  it('passes other errors on', () => {
    expect(errorOf(() => copyLogo(failWith('EACCES'), '/nowhere/logo.svg'))).toMatchObject({ code: 'EACCES' });
  });
});

describe('whenRun', () => {
  it.each([
    [true, 1],
    [false, 0],
  ])('with main: %s, calls the script %i times', (isMain, times) => {
    const script = vi.fn();
    whenRun({ main: isMain, filename: '/a.mts' }, script);
    expect(script).toHaveBeenCalledTimes(times);
  });

  it('fails on a Node that does not say which file it runs', () => {
    const script = vi.fn();
    expect(() => whenRun({ filename: '/a.mts' }, script, '/a.mts')).toThrow('needs Node 26');
    whenRun({ filename: '/a.mts' }, script, '/b.mts');
    expect(script).not.toHaveBeenCalled();
  });
});
