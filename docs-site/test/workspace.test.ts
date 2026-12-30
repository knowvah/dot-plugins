/**
 * The place of the site in this repository: in the workspace, but in no release, and
 * with its private theme in the lockfile so that the repository installs without it.
 */
import { describe, expect, it } from 'vitest';
import { inRepo, readRepo, readRepoJson } from './helpers/files.ts';

const lockfile = readRepo('pnpm-lock.yaml');

/** The lines of one entry of the lockfile, from its key to the next entry. */
function lockEntry(section: string, key: string): string {
  const inSection = lockfile.split(`\n${section}:\n`)[1]!.split(/\n(?=\w)/)[0]!;
  return inSection.split(`\n  '${key}':\n`)[1]!.split('\n\n')[0]!;
}

interface Manifest {
  private?: boolean;
  scripts: Record<string, string>;
  dependencies?: Record<string, string>;
  devDependencies: Record<string, string>;
  optionalDependencies: Record<string, string>;
}

const manifest = readRepoJson('docs-site/package.json') as Manifest;

describe('the package', () => {

  it('is private and has no script that `pnpm -r build` would run', () => {
    expect(manifest.private).toBe(true);
    expect(Object.keys(manifest.scripts)).not.toContain('build');
  });

  it('is in the workspace', () => {
    expect(readRepo('pnpm-workspace.yaml')).toContain("  - 'docs-site'\n");
  });

  it('is unknown to release-please', () => {
    expect(readRepo('release-please-config.json')).not.toContain('docs-site');
    expect(readRepo('.release-please-manifest.json')).not.toContain('docs-site');
  });
});

describe('the private theme', () => {
  const version = manifest.optionalDependencies['@knowvah/theme']!;

  it('is locked with its hash and its address, and is optional', () => {
    const entry = lockEntry('packages', `@knowvah/theme@${version}`);
    expect(entry).toMatch(/integrity: sha512-[\w+/]+=*,/);
    expect(entry).toContain(`tarball: https://npm.pkg.github.com/download/@knowvah/theme/${version}/`);
    expect(lockEntry('snapshots', `@knowvah/theme@${version}`)).toBe('    optional: true');
  });

  it('is an optional dependency of the site only', () => {
    expect(Object.keys(manifest.optionalDependencies)).toEqual(['@knowvah/theme']);
    expect(version).toMatch(/^\d+\.\d+\.\d+$/);
    expect({ ...manifest.dependencies, ...manifest.devDependencies }).not.toHaveProperty('@knowvah/theme');
  });

  it('brings in none of the packages that the site does not use', () => {
    expect(lockfile).not.toMatch(/^ {2}'?canvas@/m);
    expect(lockfile).not.toMatch(/^ {2}'?@heroicons\/react@/m);
  });

  it('needs no .npmrc, which would send every @knowvah package to GitHub Packages', () => {
    expect(inRepo('.npmrc')).toBe(false);
    expect(inRepo('docs-site/.npmrc')).toBe(false);
  });
});
