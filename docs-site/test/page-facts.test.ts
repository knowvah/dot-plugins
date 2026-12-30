/** What the pages state about the packages, compared with the packages themselves. */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import * as plugin from '@knowvah/vitepress-plugin-dot';
import { createMarkdownRenderer, disposeMdItInstance } from 'vitepress';
import { describe, expect, it } from 'vitest';
import { englishPages, englishUrl, PAGES_ROOT } from '../.vitepress/pages.ts';
import { SAMPLE_ENGINES } from '../.vitepress/sample-fence.ts';
import { readRepo, readRepoJson } from './helpers/files.ts';
import { parsePage } from './helpers/lint.ts';

const GETTING_STARTED = 'getting-started.md';
const CHOOSE_A_PLUGIN = 'choose-a-plugin.md';
const ENGINE = '@knowvah/dot-engine';

const readPage = (page: string): string => readFileSync(join(PAGES_ROOT, page), 'utf8');

interface PublishedPackage {
  /** In the repository: `packages/core`. */
  folder: string;
  name: string;
  engines: { node: string };
  peerDependencies: Record<string, string>;
  devDependencies: Record<string, string>;
}

/** The packages on npm: those that release-please releases. */
const published = Object.keys(readRepoJson('.release-please-manifest.json') as object).map(
  (folder) => ({ folder, ...(readRepoJson(`${folder}/package.json`) as object) }) as PublishedPackage,
);

const publishedAs = (name: string): PublishedPackage => published.find((one) => one.name === name)!;

/** The text of a section, from its heading (of level 2 or 3) with the anchor to the next heading. */
// Code review: a line that starts with "## " inside a block also ends a section. Revisit if a page
// shows Markdown with such a heading.
function section(page: string, anchor: string): string {
  const found = readPage(page).split(/^(?=#{2,3} )/m).find((part) => part.split('\n')[0]!.endsWith(`{#${anchor}}`));
  if (found === undefined) throw new Error(`${page} has no section {#${anchor}}`);
  return found;
}

/** The blocks of one language in a section. */
const blocksIn = (text: string, language: string): string[] =>
  parsePage(text).fences.filter(({ info }) => info === language).map(({ body }) => body);

/** The lowest version of a range such as `>=2.0.0` or `>=18`. */
function lowest(range: string): string {
  const version = /^>=(\d+(?:\.\d+\.\d+)?)$/.exec(range)?.[1];
  if (version === undefined) throw new Error(`"${range}" is not of the form >=1.2.3; teach this test to read it`);
  return version;
}
const major = (version: string): string => /\d+/.exec(version)![0];

describe('the anchors', () => {
  it.each(['engine-version', 'fence-options', 'dark-mode', 'errors', 'large-graphs'])(
    'that the pages of the plugins link to exist: %s',
    (anchor) => {
      expect(section(GETTING_STARTED, anchor)).toMatch(/^## \S/);
    },
  );

  it('exist wherever a page links to one', async () => {
    // VitePress finds a link to a page that does not exist, but not one to a missing heading.
    const md = await createMarkdownRenderer('.');
    const pages = englishPages(PAGES_ROOT);
    // Code review: no quote at the end on purpose; lizard miscounts a regex with three quotes and joins
    // the functions after it. Revisit if lizard reads it.
    const anchors = pages.flatMap((page) =>
      [...md.render(readPage(page)).matchAll(/<h\d id="([^"]+)/g)].map(([, id]) => `${englishUrl(page)}#${id}`),
    );
    const targets = pages.flatMap((page) =>
      parsePage(readPage(page)).links.map((link) => (link.startsWith('#') ? englishUrl(page) + link : link)),
    );
    expect(targets.filter((link) => !/^(\/|https:\/\/)/.test(link))).toEqual([]);
    const toHeadings = targets.filter((link) => link.startsWith('/') && link.includes('#'));
    expect(toHeadings).toContain('/choose-a-plugin#build-or-browser');
    expect(toHeadings.filter((link) => !anchors.includes(link))).toEqual([]);
  });
});

/** The rows of the two tables of "Choose a plugin": what a reader uses or wants, its section, what to install. */
const TOOLS = [
  ['VitePress', 'vitepress', '@knowvah/vitepress-plugin-dot'],
  ['Docusaurus', 'docusaurus', '@knowvah/docusaurus-plugin-dot'],
  ['Eleventy', 'eleventy', '@knowvah/eleventy-plugin-dot'],
  ['Another tool with markdown-it', 'markdown-it', '@knowvah/dot-markdown-it'],
  ['React', 'react', '@knowvah/dot-react'],
  ['Angular, Svelte, Solid or plain HTML', 'web-component', '@knowvah/dot-core'],
  ['VS Code', 'vs-code', 'knowvah.dot-vscode'],
  ['To show a graph that is too large for a picture', 'large-graphs', '@knowvah/dot-explorer'],
  ['To work with graphs in your own code', 'library', ENGINE],
] as const;
const VS_CODE = 'packages/vscode';

describe('"Choose a plugin"', () => {
  const page = parsePage(readPage(CHOOSE_A_PLUGIN));
  const sectionOf = (name: string): string => section(CHOOSE_A_PLUGIN, TOOLS.find(([, , install]) => install === name)![1]);
  const commandsFor = (name: string): string[] => blocksIn(sectionOf(name), 'bash');

  /** The README until the plugin has its page on this site; then replace the link. */
  function moreAbout(folder: string, text: string): string[] {
    const readme = `https://github.com/knowvah/dot-plugins/tree/main/${folder}#readme`;
    const own = `/plugins/${folder.split('/')[1]}`;
    return parsePage(text).links.filter((link) => link === readme || link.split('#')[0] === own);
  }

  it('has a row for every tool, with what to install', () => {
    const rows = [...readPage(CHOOSE_A_PLUGIN).matchAll(/^\| \[(.+?)\]\(#(.+?)\) \| .*`(.+?)` \|$/gm)];
    expect(rows.map(([, ...cells]) => cells)).toEqual(TOOLS);
  });

  it('has every published package in its tables', () => {
    const names = TOOLS.map(([, , install]) => install).filter((name) => name.startsWith('@') && name !== ENGINE);
    expect(published.map(({ name }) => name).sort()).toEqual([...names].sort());
  });

  it.each(published)('has the command that installs $name, and the engine with it', ({ name }) => {
    expect(commandsFor(name)).toHaveLength(1);
    expect(commandsFor(name)[0]).toMatch(new RegExp(`^npm i( -D)? ${name} ${ENGINE}$`));
  });

  it('has the command that installs the engine alone', () => {
    expect(commandsFor(ENGINE)).toEqual([`npm i ${ENGINE}`]);
  });

  it.each(published)('leads to more about $name', ({ folder, name }) => {
    expect(moreAbout(folder, sectionOf(name))).toHaveLength(1);
  });

  it('has the extension for VS Code, in both shops', () => {
    const { publisher, name, engines } = readRepoJson(`${VS_CODE}/package.json`) as {
      publisher: string; name: string; engines: { vscode: string };
    };
    const id = `${publisher}.${name}`;
    expect(commandsFor(id)).toEqual([`code --install-extension ${id}`]);
    expect(moreAbout(VS_CODE, sectionOf(id))).toHaveLength(1);
    expect(page.links).toContain(`https://marketplace.visualstudio.com/items?itemName=${id}`);
    expect(page.links).toContain(`https://open-vsx.org/extension/${publisher}/${name}`);
    expect(sectionOf(id)).toContain(`VS Code ${/\d+\.\d+/.exec(engines.vscode)![0]} or later`);
  });

  it('has the lowest versions of the tools', () => {
    const react = publishedAs('@knowvah/dot-react');
    expect(sectionOf(react.name)).toContain(`React ${major(lowest(react.peerDependencies['react']!))} or later`);
    // Its `peerDependencies` also allow Eleventy 2, which cannot load the plugin. This is what it is tested with.
    const eleventy = publishedAs('@knowvah/eleventy-plugin-dot');
    expect(sectionOf(eleventy.name)).toContain(`Eleventy ${major(eleventy.devDependencies['@11ty/eleventy']!)} or later`);
  });

  it('links to what the plugins share, and does not explain it again', () => {
    expect(page.links).toEqual(expect.arrayContaining(['/getting-started#engine-version', '/getting-started#fence-options']));
  });

  it('has the comparison that the pages of the plugins link to', () => {
    expect(section(CHOOSE_A_PLUGIN, 'build-or-browser')).toMatch(/^## \S/);
  });
});

describe('the start page', () => {
  it('leads to the two first pages before anything else', () => {
    expect(parsePage(readPage('index.md')).links.slice(0, 2)).toEqual(['/getting-started', '/choose-a-plugin']);
  });
});

describe('the first graph', () => {
  it('is drawn below its source, and is the same graph', () => {
    const { fences } = parsePage(readPage(GETTING_STARTED));
    const [markdown] = fences.filter(({ info }) => info === 'md').map(({ body }) => parsePage(body).fences);
    const drawn = fences.find(({ info }) => info === 'graphviz')!;
    expect(markdown).toEqual([{ info: 'dot', body: drawn.body }]);
  });
});

describe('the first steps', () => {
  const NAME = '@knowvah/vitepress-plugin-dot';
  const text = section(GETTING_STARTED, 'first-graph');

  it('install the plugin and the engine', () => {
    expect(blocksIn(text, 'bash')[0]!.split('\n')).toContain(`npm i -D vitepress ${NAME} ${ENGINE}`);
  });

  it('import only what the plugin has', () => {
    const { exports } = readRepoJson(`${publishedAs(NAME).folder}/package.json`) as { exports: object };
    const code = blocksIn(text, 'ts').join('\n');
    const paths = [...code.matchAll(/'@knowvah\/vitepress-plugin-dot([^']*)'/g)].map(([, path]) => `.${path}`);
    expect(paths).toEqual(['.', './style.css']);
    expect(Object.keys(exports)).toEqual(expect.arrayContaining(paths));
    const names = [...code.matchAll(/import \{ (\w+) \} from '@knowvah/g)].map(([, name]) => name);
    expect(names).toEqual(['withDot']);
    expect(Object.keys(plugin)).toEqual(expect.arrayContaining(names));
  });
});

describe('the versions', () => {
  const text = section(GETTING_STARTED, 'engine-version');
  const rows = text.split('\n').filter((line) => line.startsWith('|'));

  it.each(published)('has the lowest engine version of $name', ({ name, peerDependencies }) => {
    const row = rows.find((line) => line.includes(`\`${name}\``)) ?? rows.find((line) => line.includes('other'));
    expect(row).toContain(`| ${lowest(peerDependencies[ENGINE]!)} or later |`);
  });

  it('have the lowest Node of all packages, here and in the introduction', () => {
    const node = [...new Set(published.map(({ engines }) => major(lowest(engines.node))))];
    expect(node).toHaveLength(1);
    expect(text).toContain(`The npm packages need Node ${node[0]} or later.`);
    expect(readPage(GETTING_STARTED)).toContain(`You need [Node](https://nodejs.org) ${node[0]} or later.`);
  });

  it('have the engine that the README of the plugin asks for with nop', () => {
    const [, since] = /`@knowvah\/dot-engine` (\d+\.\d+) or later there are also `nop`/.exec(
      readRepo('packages/vitepress/README.md'),
    )!;
    expect(text).toContain(`\`nop\`, \`nop1\` and \`nop2\` need dot-engine ${since}.0 or later`);
  });
});

describe('the options in a fence', () => {
  it('name every engine', () => {
    const [list] = /^- \*\*Engines:\*\*[^[]*/m.exec(section(GETTING_STARTED, 'fence-options'))!;
    const named = [...list.matchAll(/`(\w+)`/g)].map(([, name]) => name);
    expect(named.sort()).toEqual([...SAMPLE_ENGINES].sort());
  });
});

describe('the CSS for dark mode', () => {
  it('is what this site uses', () => {
    const [css] = blocksIn(section(GETTING_STARTED, 'dark-mode'), 'css');
    const rules = css!.match(/^\S[^{]*\{[^}]*\}/gm)!;
    expect(rules).toHaveLength(2);
    // Code review: this finds a rule in custom.css also behind a longer selector or within @media. Revisit
    // if these rules get either there.
    const own = readRepo('docs-site/.vitepress/theme/custom.css');
    expect(rules.filter((rule) => !own.includes(rule))).toEqual([]);
  });
});

describe('the error', () => {
  it('on the page is what the plugin makes of the graph above it', async () => {
    const text = section(GETTING_STARTED, 'errors');
    const [graph] = blocksIn(text, 'dot');
    // VitePress keeps one renderer, and helpers/lint.ts has made it without the plugin.
    disposeMdItInstance();
    const md = await createMarkdownRenderer('.', plugin.withDot({ markdown: {} }).markdown);
    const panel = md.render(`\`\`\`dot\n${graph}\n\`\`\`\n`).trim();
    expect(panel).toMatch(/^<div class="dot-diagram-error" role="alert">/);
    expect(text.split('\n')).toContain(panel);
  });
});
