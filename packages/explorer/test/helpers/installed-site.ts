import { cp, mkdir, realpath, rm, symlink, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import manifest from '../../package.json' with { type: 'json' };

const PACKAGE = fileURLToPath(new URL('../..', import.meta.url));
const SITES = join(PACKAGE, 'test/sites');
/** Inside the repository, because Vite's dev server serves nothing from outside it. */
const INSTALLED = join(PACKAGE, 'test/sites/.installed');

/**
 * Copies a test site and installs the built package in it, as npm would. A link to the package would not do:
 * bundlers treat linked packages as the site's own code, and that hides problems.
 * `tool` is what the site is built with, and `toolParts` its dependencies that the site uses directly.
 */
export async function installSite(name: string, tool?: string, toolParts: string[] = []): Promise<string> {
  const site = join(INSTALLED, name);
  await rm(site, { recursive: true, force: true });
  await cp(join(SITES, name), site, { recursive: true });
  const modules = join(site, 'node_modules');
  const copy = join(modules, manifest.name);
  await mkdir(copy, { recursive: true });
  await cp(join(PACKAGE, 'dist'), join(copy, 'dist'), { recursive: true });
  await cp(join(PACKAGE, 'package.json'), join(copy, 'package.json'));
  // Without this the site would count as part of our package, and bundlers would not use the copy.
  await writeFile(join(site, 'package.json'), JSON.stringify({ name: `site-${name}`, private: true, type: 'module' }));
  const link = async (dependency: string, from: string) => {
    await mkdir(dirname(join(modules, dependency)), { recursive: true });
    await symlink(join(from, dependency), join(modules, dependency));
  };
  const own = join(PACKAGE, 'node_modules');
  const needed = [...Object.keys(manifest.dependencies), ...Object.keys(manifest.peerDependencies)];
  await Promise.all(needed.map((dependency) => link(dependency, own)));
  if (tool) {
    await link(tool, own);
    // pnpm keeps a package's dependencies beside it. npm would put them in the site.
    const beside = dirname(await realpath(join(own, tool)));
    await Promise.all(toolParts.map((dependency) => link(dependency, beside)));
  }
  return site;
}
