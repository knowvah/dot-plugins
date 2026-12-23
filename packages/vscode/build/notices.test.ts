import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { bundledPackages, formatNotices } from './notices.js';

const ENGINE = {
  name: '@knowvah/dot-engine',
  version: '2.14.3',
  license: 'EPL-2.0',
  repository: { type: 'git', url: 'git+https://github.com/knowvah/dot-engine.git' },
};
const ENGINE_FILE = 'node_modules/@knowvah/dot-engine/dist/index.js';

let root: string;

function addPackage(folder: string, manifest: object, licenseText?: string): void {
  mkdirSync(join(root, folder, 'dist'), { recursive: true });
  writeFileSync(join(root, folder, 'package.json'), JSON.stringify(manifest));
  if (licenseText !== undefined) writeFileSync(join(root, folder, 'LICENSE'), licenseText);
}

const metafile = (inputs: Record<string, number>) => ({
  outputs: {
    'dist/extension.js': {
      inputs: Object.fromEntries(
        Object.entries(inputs).map(([file, bytesInOutput]) => [file, { bytesInOutput }]),
      ),
    },
  },
});

beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), 'dot-notices-'));
  addPackage('.', { name: 'dot-vscode', version: '1.0.0', license: 'MIT' }, 'own license');
});
afterEach(() => rmSync(root, { recursive: true }));

describe('bundledPackages', () => {
  it('lists each bundled package once, sorted, without the extension itself', () => {
    addPackage('node_modules/zeta', { name: 'zeta', version: '1.2.3', license: 'MIT' }, 'zeta text\n');
    addPackage('node_modules/@knowvah/dot-engine', ENGINE, 'engine text');
    const files = { 'src/extension.ts': 9, 'node_modules/zeta/dist/a.js': 5, 'node_modules/zeta/dist/b.js': 5, [ENGINE_FILE]: 7 };
    expect(bundledPackages(metafile(files), root)).toEqual([
      { name: '@knowvah/dot-engine', version: '2.14.3', license: 'EPL-2.0', source: 'https://github.com/knowvah/dot-engine', text: 'engine text' },
      { name: 'zeta', version: '1.2.3', license: 'MIT', source: undefined, text: 'zeta text' },
    ]);
  });

  it('leaves out the extension when its folder is given with a trailing slash', () => {
    expect(bundledPackages(metafile({ 'src/extension.ts': 9 }), `${root}/`)).toEqual([]);
  });

  it('skips a package that adds no bytes', () => {
    addPackage('node_modules/types', { name: 'types', version: '1.0.0', license: 'MIT' }, 'text');
    expect(bundledPackages(metafile({ 'node_modules/types/dist/a.js': 0 }), root)).toEqual([]);
  });

  it('looks past a nested package.json that has no name', () => {
    addPackage('node_modules/zeta', { name: 'zeta', version: '1.2.3', license: 'MIT' }, 'zeta text');
    writeFileSync(join(root, 'node_modules/zeta/dist/package.json'), '{"type":"module"}');
    expect(bundledPackages(metafile({ 'node_modules/zeta/dist/a.js': 5 }), root).map(({ name }) => name)).toEqual(['zeta']);
  });

  it('refuses a package without a license file', () => {
    addPackage('node_modules/bare', { name: 'bare', version: '1.0.0', license: 'MIT' });
    expect(() => bundledPackages(metafile({ 'node_modules/bare/dist/a.js': 5 }), root)).toThrow(
      'bare 1.0.0 is bundled but has no license file',
    );
  });

  it('uses the copied license for a package that leaves it out', () => {
    addPackage('node_modules/@math.gl/core', { name: '@math.gl/core', version: '4.1.1', license: 'MIT' });
    const [mathGl] = bundledPackages(metafile({ 'node_modules/@math.gl/core/dist/a.js': 5 }), root);
    expect(mathGl.text).toMatch(/^MIT License\n\nCopyright \(c\) 2017 Uber/);
    expect(mathGl.text).toContain('gl-matrix');
  });

  it('refuses another version of that package until its license is checked', () => {
    addPackage('node_modules/@math.gl/core', { name: '@math.gl/core', version: '4.1.2', license: 'MIT' });
    expect(() => bundledPackages(metafile({ 'node_modules/@math.gl/core/dist/a.js': 5 }), root)).toThrow(
      '@math.gl/core 4.1.2 is bundled but has no license file',
    );
  });

  it('prefers the license in the package over the copied one', () => {
    addPackage('node_modules/@math.gl/core', { name: '@math.gl/core', version: '4.1.1', license: 'MIT' }, 'its own');
    expect(bundledPackages(metafile({ 'node_modules/@math.gl/core/dist/a.js': 5 }), root)[0].text).toBe('its own');
  });

  it('adds the notices for what a package has bundled itself', () => {
    addPackage('node_modules/@knowvah/dot-engine', ENGINE, 'engine text\n');
    writeFileSync(join(root, 'node_modules/@knowvah/dot-engine/THIRD-PARTY-NOTICES.md'), 'Delaunator, ISC text\n');
    expect(bundledPackages(metafile({ [ENGINE_FILE]: 5 }), root)[0].text).toBe('engine text\n\nDelaunator, ISC text');
  });

  it('accepts ISC', () => {
    addPackage('node_modules/flatbush', { name: 'flatbush', version: '4.10.0', license: 'ISC' }, 'isc text');
    expect(bundledPackages(metafile({ 'node_modules/flatbush/index.js': 5 }), root)[0].license).toBe('ISC');
  });

  it.each([['GPL-3.0'], [undefined]])('refuses the license %s', (license) => {
    addPackage('node_modules/odd', { name: 'odd', version: '1.0.0', license }, 'text');
    expect(() => bundledPackages(metafile({ 'node_modules/odd/dist/a.js': 5 }), root)).toThrow(
      `odd 1.0.0 is bundled under an unexpected license: ${license ?? 'none'}`,
    );
  });

  it('refuses an EPL-2.0 package that does not say where its source is', () => {
    addPackage('node_modules/@knowvah/dot-engine', { ...ENGINE, repository: undefined }, 'text');
    expect(() => bundledPackages(metafile({ [ENGINE_FILE]: 5 }), root)).toThrow(
      '@knowvah/dot-engine 2.14.3 is EPL-2.0, so its package.json must name a repository',
    );
  });
});

describe('formatNotices', () => {
  it('uses the approved wording for the engine, followed by its license', () => {
    const engine = { name: ENGINE.name, version: '2.14.3', license: 'EPL-2.0', source: 'https://github.com/knowvah/dot-engine', text: 'FULL EPL TEXT' };
    expect(formatNotices([engine])).toContain(
      'This extension includes @knowvah/dot-engine, licensed under the Eclipse Public License 2.0. ' +
        'Its source code is available at https://github.com/knowvah/dot-engine.\n\nFULL EPL TEXT\n',
    );
  });

  it('names the version and license of every other package', () => {
    const zeta = { name: 'zeta', version: '1.2.3', license: 'MIT', source: undefined, text: 'ZETA TEXT' };
    expect(formatNotices([zeta])).toContain('zeta 1.2.3 (MIT)\n\nZETA TEXT\n');
  });
});
