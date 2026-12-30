import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const PACKAGE_PATH = 'packages/language';

/** Read a JSON file by its path from the repository root. */
function readJson(path: string): Record<string, unknown> {
  return JSON.parse(readFileSync(new URL(`../../../${path}`, import.meta.url), 'utf8')) as Record<string, unknown>;
}

describe('the package is private', () => {
  it('is marked private, so it cannot be published', () => {
    expect(readJson(`${PACKAGE_PATH}/package.json`).private).toBe(true);
  });

  it('is in neither release-please file', () => {
    const config = readJson('release-please-config.json').packages as Record<string, unknown>;
    const manifest = readJson('.release-please-manifest.json');

    expect(Object.keys(config)).not.toContain(PACKAGE_PATH);
    expect(Object.keys(manifest)).not.toContain(PACKAGE_PATH);
    expect(Object.keys(config)).toContain('packages/core');
  });
});
