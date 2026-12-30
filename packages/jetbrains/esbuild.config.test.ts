import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import * as esbuild from 'esbuild';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { browserOptions, buildWeb, NOTICES_FILE } from './esbuild.config.mjs';

let root: string;

function addPackage(name: string, license: string): string {
  const folder = join(root, 'node_modules', name);
  mkdirSync(join(folder, 'dist'), { recursive: true });
  writeFileSync(join(folder, 'package.json'), JSON.stringify({ name, version: '1.2.3', license }));
  writeFileSync(join(folder, 'LICENSE'), `${name} license text`);
  return `node_modules/${name}/dist/index.js`;
}

/** What esbuild reports for a page that holds `file`. */
const bundleOf = (file: string) => async () => ({ 'web/preview.js': { inputs: { [file]: { bytesInOutput: 10 } } } });

beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), 'dot-web-build-'));
  writeFileSync(join(root, 'package.json'), JSON.stringify({ name: 'dot-jetbrains', version: '1.0.0' }));
});
afterEach(() => rmSync(root, { recursive: true }));

describe('buildWeb', () => {
  it('writes the notices of what the pages bundle', async () => {
    await buildWeb({ root, bundle: bundleOf(addPackage('zeta', 'MIT')) });

    const notices = readFileSync(join(root, NOTICES_FILE), 'utf8');
    expect(notices).toContain('zeta 1.2.3 (MIT)');
    expect(notices).toContain('zeta license text');
  });

  it('adds the notice of the attribute table: its license, the dot-engine commit and the Graphviz tag', async () => {
    await buildWeb({ root, bundle: bundleOf(addPackage('zeta', 'MIT')) });

    const notices = readFileSync(join(root, NOTICES_FILE), 'utf8');
    const table = JSON.parse(readFileSync(new URL('../language/data/dot-table.json', import.meta.url), 'utf8'));
    expect(table.license).toBe('EPL-2.0');
    expect(notices).toContain('DOT attribute table (EPL-2.0)');
    expect(notices).toContain(`https://github.com/knowvah/dot-engine, commit ${table.source.engineCommit}`);
    expect(notices).toContain(`https://gitlab.com/graphviz/graphviz, tag ${table.source.graphvizTag}`);
    // After the licenses of the packages, as the last notice.
    expect(notices.indexOf('DOT attribute table')).toBeGreaterThan(notices.indexOf('zeta license text'));
    expect(notices.endsWith('\n')).toBe(true);
  });

  it('fails, naming the package, when a page bundles an unexpected license', async () => {
    const build = buildWeb({ root, bundle: bundleOf(addPackage('copyleft', 'GPL-3.0')) });

    await expect(build).rejects.toThrow('copyleft 1.2.3 is bundled under an unexpected license: GPL-3.0');
    expect(existsSync(join(root, NOTICES_FILE))).toBe(false);
  });
});

describe('browserOptions', () => {
  it('bundles dot-core for a page without the Node modules its main entry imports', async () => {
    const result = await esbuild.build({
      ...browserOptions,
      stdin: { contents: "import { resolveConfig } from '@knowvah/dot-core'; globalThis.config = resolveConfig({});", resolveDir: import.meta.dirname },
      write: false,
      logLevel: 'silent',
    });

    expect(result.errors).toEqual([]);
    expect(result.warnings).toEqual([]);
    const inputs = Object.keys(result.metafile!.inputs);
    expect(inputs.filter((input) => input.startsWith('node-only:')).sort()).toEqual(['node-only:child_process', 'node-only:module', 'node-only:url']);
    expect(result.outputFiles![0]!.text).not.toMatch(/require\("(node:)?(child_process|module|url)"\)/);
  });
});
