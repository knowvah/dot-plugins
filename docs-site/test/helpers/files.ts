/** The files of the repository that the tests read. */
import { existsSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

export const SITE = join(import.meta.dirname, '../..');
export const REPO = join(SITE, '..');
export const FIXTURES = join(SITE, 'test/fixtures');

export const readRepo = (path: string): string => readFileSync(join(REPO, path), 'utf8');
export const readRepoJson = (path: string): unknown => JSON.parse(readRepo(path));
export const inRepo = (path: string): boolean => existsSync(join(REPO, path));

/** Runs `use` with a new empty folder, and removes the folder afterwards. */
export async function withTempDir(use: (dir: string) => unknown): Promise<void> {
  const dir = mkdtempSync(join(tmpdir(), 'docs-site-'));
  try {
    await use(dir);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}
