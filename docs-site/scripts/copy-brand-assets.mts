// SPDX-License-Identifier: EPL-2.0
/**
 * Copies the logo of `@knowvah/theme` to `pages/public/`. VitePress takes the logo and the
 * icon of a site as addresses, so they have to be files of the site. The copy is not in
 * git; `docs:dev` and `docs:build` make it. Without the theme there is no logo.
 */
import { copyFileSync, mkdirSync, rmSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { PAGES_ROOT, PUBLIC_FOLDER } from '../.vitepress/pages.ts';
import { LOGO_URL, resolveFromSite, resolveIfInstalled, THEME_LOGO, type Resolve } from '../.vitepress/theme-source.ts';
import { whenRun } from './run.mts';

/** VitePress serves this file at `LOGO_URL`. */
export const LOGO_COPY = join(PAGES_ROOT, PUBLIC_FOLDER, LOGO_URL);

/**
 * Without the theme, a copy from an earlier build is removed.
 *
 * Code review: a logo that does not resolve is reported as "no theme", even with
 * DOCS_REQUIRE_THEME=1, while lookOf still links it. Revisit when @knowvah/theme is upgraded.
 */
export function copyLogo(resolve: Resolve, to: string): 'copied' | 'no theme' {
  const from = resolveIfInstalled(resolve, THEME_LOGO);
  if (from === null) {
    rmSync(to, { force: true });
    return 'no theme';
  }
  mkdirSync(dirname(to), { recursive: true });
  copyFileSync(from, to);
  return 'copied';
}

export function main(to: string = LOGO_COPY): void {
  console.log(`copy-brand-assets: logo: ${copyLogo(resolveFromSite, to)}`);
}

whenRun(import.meta, main);
