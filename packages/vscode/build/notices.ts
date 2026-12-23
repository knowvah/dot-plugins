// SPDX-License-Identifier: MIT
/** Lists the packages esbuild put in the bundles, with their licenses. The .vsix ships the result. */
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';

const EPL = 'EPL-2.0';
/** Any other license fails the build until someone has checked it. */
const ALLOWED_LICENSES = ['MIT', 'ISC', EPL];
const LICENSE_FILE = /^(licen[cs]e|copying)(\.(md|txt))?$/i;
/** What a package has bundled itself. esbuild cannot see that. */
const NOTICES_FILE = /^third[-_]party[-_]notices(\.(md|txt))?$/i;
/**
 * Packages whose npm download leaves out its license file, with a copy from the project's tag for that version.
 * Another version fails the build, so that its license is checked again. When upgrading, copy the new file.
 */
const COPIED_LICENSES: Record<string, { version: string; file: string }> = {
  '@loaders.gl/core': { version: '4.5.5', file: 'loaders.gl-4.5.5.txt' },
  '@loaders.gl/images': { version: '4.5.5', file: 'loaders.gl-4.5.5.txt' },
  '@loaders.gl/loader-utils': { version: '4.5.5', file: 'loaders.gl-4.5.5.txt' },
  '@loaders.gl/worker-utils': { version: '4.5.5', file: 'loaders.gl-4.5.5.txt' },
  '@math.gl/core': { version: '4.1.1', file: 'math.gl-4.1.1.txt' },
  '@math.gl/types': { version: '4.1.1', file: 'math.gl-4.1.1.txt' },
  '@math.gl/web-mercator': { version: '4.1.1', file: 'math.gl-4.1.1.txt' },
};
const SEPARATOR = '='.repeat(80);

/** The part of esbuild's metafile used here. */
export interface BundleInfo {
  outputs: Record<string, { inputs: Record<string, { bytesInOutput: number }> }>;
}

export interface BundledPackage {
  name: string;
  version: string;
  license: string;
  /** Where the source code is, if the package says. */
  source: string | undefined;
  text: string;
}

interface Manifest {
  name?: string;
  version: string;
  license?: string;
  repository?: string | { url: string };
}

/** The nearest folder above `file` whose package.json has a name; some nested ones only set `type`. */
function findPackage(file: string): { folder: string; manifest: Manifest & { name: string } } {
  for (let folder = dirname(file); ; folder = dirname(folder)) {
    const path = join(folder, 'package.json');
    if (existsSync(path)) {
      const manifest = JSON.parse(readFileSync(path, 'utf8')) as Manifest;
      if (manifest.name) return { folder, manifest: { ...manifest, name: manifest.name } };
    }
    if (folder === dirname(folder)) throw new Error(`${file} is bundled but belongs to no package`);
  }
}

function sourceOf({ repository }: Manifest): string | undefined {
  const url = typeof repository === 'string' ? repository : repository?.url;
  return url?.replace(/^git\+/, '').replace(/\.git$/, '');
}

function findLicense(folder: string, { name, version }: { name: string; version: string }): string | undefined {
  const own = readdirSync(folder).find((entry) => LICENSE_FILE.test(entry));
  if (own) return join(folder, own);
  const copied = COPIED_LICENSES[name];
  return copied?.version === version ? join(import.meta.dirname, 'licenses', copied.file) : undefined;
}

function describePackage(folder: string, manifest: Manifest & { name: string }): BundledPackage {
  const { name, version, license } = manifest;
  const id = `${name} ${version}`;
  if (!license || !ALLOWED_LICENSES.includes(license)) {
    throw new Error(`${id} is bundled under an unexpected license: ${license ?? 'none'}`);
  }
  const file = findLicense(folder, { name, version });
  if (!file) throw new Error(`${id} is bundled but has no license file`);
  const source = sourceOf(manifest);
  if (license === EPL && !source) {
    throw new Error(`${id} is ${EPL}, so its package.json must name a repository`);
  }
  const notices = readdirSync(folder).filter((entry) => NOTICES_FILE.test(entry)).map((entry) => join(folder, entry));
  const text = [file, ...notices].map((path) => readFileSync(path, 'utf8').trim()).join('\n\n');
  return { name, version, license, source, text };
}

/** Every package with code in a bundle, except the one at `root`. Throws if a license needs attention. */
export function bundledPackages({ outputs }: BundleInfo, root: string): BundledPackage[] {
  const packages = new Map<string, BundledPackage>();
  for (const { inputs } of Object.values(outputs)) {
    for (const [file, { bytesInOutput }] of Object.entries(inputs)) {
      if (bytesInOutput === 0) continue;
      const { folder, manifest } = findPackage(join(root, file));
      if (folder === resolve(root) || packages.has(folder)) continue;
      packages.set(folder, describePackage(folder, manifest));
    }
  }
  return [...packages.values()].sort((a, b) => (a.name < b.name ? -1 : 1));
}

function introduce({ name, version, license, source }: BundledPackage): string {
  if (license !== EPL) return `${name} ${version} (${license})`;
  // Wording approved by the maintainer. Do not change it without asking.
  return (
    `${name} ${version} (${license})\n\n` +
    `This extension includes ${name}, licensed under the Eclipse Public License 2.0. ` +
    `Its source code is available at ${source}.`
  );
}

export function formatNotices(packages: BundledPackage[]): string {
  const heading = 'Third-party notices\n\nThis extension includes the packages below, each under its own license.\n';
  const sections = packages.map((item) => `${SEPARATOR}\n${introduce(item)}\n\n${item.text}\n`);
  return [heading, ...sections].join('\n');
}
