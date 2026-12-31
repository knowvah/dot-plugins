/**
 * Whether the look of the site is installed. `@knowvah/theme` is a private package: an
 * install without access to it skips it, and the site is then built with the look of
 * VitePress. A build that is deployed sets `DOCS_REQUIRE_THEME=1` and fails instead.
 */
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

export const REQUIRE_THEME_ENV = 'DOCS_REQUIRE_THEME';

const THEME = '@knowvah/theme';
/**
 * The theme's CSS for VitePress. Its own file, because pnpm leaves a dead link when it skips the
 * package.
 *
 * Code review: @heroicons/react is overridden out, so the theme's ./icons and ./react exports
 * may not load. Revisit if a theme JS export is ever imported.
 */
export const THEME_CSS = `${THEME}/vitepress`;

export type ThemeSource =
  /** `css` is the absolute path of the theme's CSS for VitePress. */
  | { installed: true; css: string }
  | { installed: false; warning: string };

export type Resolve = (id: string) => string;

/** Resolves as a file of this package does. */
export const resolveFromSite: Resolve = createRequire(import.meta.url).resolve;

/** The path of a module, or null when it is not installed. */
export function resolveIfInstalled(resolve: Resolve, id: string): string | null {
  try {
    return resolve(id);
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'MODULE_NOT_FOUND') return null;
    throw error;
  }
}

const MISSING = `${THEME} is not installed`;

/** Throws when the theme is missing and the environment requires it. */
export function findTheme(resolve: Resolve, env: NodeJS.ProcessEnv): ThemeSource {
  const css = resolveIfInstalled(resolve, THEME_CSS);
  if (css !== null) return { installed: true, css };
  if (env[REQUIRE_THEME_ENV] === '1') {
    throw new Error(
      `${MISSING}, and ${REQUIRE_THEME_ENV}=1 requires it. In CI: look for a warning about it in the step ` +
        'that runs `pnpm install`. If the download failed, run the job again. If access was refused, open the ' +
        'package\'s settings on GitHub and give this repository read access under "Manage Actions access".',
    );
  }
  return {
    installed: false,
    warning: `${MISSING}: the site is built without the Knowvah look. That is fine for a preview.`,
  };
}

export const installedTheme = (
  env: NodeJS.ProcessEnv = process.env,
  resolve: Resolve = resolveFromSite,
): ThemeSource => findTheme(resolve, env);

/** The logo of the theme as a file of the site; `scripts/copy-brand-assets.mts` puts it there. */
export const LOGO_URL = '/knowvah_logo.svg';
export const THEME_LOGO = `${THEME}/assets${LOGO_URL}`;
const PLAIN_CSS = fileURLToPath(new URL('./theme/plain.css', import.meta.url));

/** What the configuration of the site takes from the theme. */
export interface Look {
  /** For the bar at the top. */
  logo: string | undefined;
  /** For the `<head>` of each page. */
  head: [string, Record<string, string>][];
  /** For Vite: `theme/index.ts` imports the theme's CSS whether it is there or not. */
  alias: Record<string, string>;
  /** For whoever builds the site. */
  warnings: string[];
}

export function lookOf(theme: ThemeSource): Look {
  if (!theme.installed) {
    return { logo: undefined, head: [], alias: { [THEME_CSS]: PLAIN_CSS }, warnings: [theme.warning] };
  }
  return {
    logo: LOGO_URL,
    head: [['link', { rel: 'icon', type: 'image/svg+xml', href: LOGO_URL }]],
    alias: { [THEME_CSS]: theme.css },
    warnings: [],
  };
}
