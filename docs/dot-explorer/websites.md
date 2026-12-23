# The explorer on a website

How to put a large graph on a page with `<dot-explorer>`, for each kind of site. What
the element does, its events and its limits are in the
[package README](../../packages/explorer/README.md#in-a-web-page).

Use it for graphs too large to read as a picture. For the rest, a DOT code block and
the plugin for your site are simpler, and need no JavaScript.

## Every site

1. Install the package and the engine it uses:

   ```bash
   npm i @knowvah/dot-explorer @knowvah/dot-engine
   ```

2. Give the graph positions, once. Save this as `lay-out.mjs`:

   ```js
   import { readFileSync, writeFileSync } from 'node:fs';
   import { encodeBytes, parse, render } from '@knowvah/dot-engine';

   const graph = parse(readFileSync('in.gv'));
   writeFileSync('network.gv', encodeBytes(render(graph, 'xdot', { engine: 'dot' })));
   ```

   `xdot` is DOT text that also holds the exact drawing. Then run `node lay-out.mjs`. The engine can also be `neato`, `fdp`, `sfdp`, `circo`,
   `twopi`, `osage` or `patchwork`. Graphs with thousands of nodes can take minutes.

3. Put `network.gv` where your site keeps static files. Readers download the whole
   file, so check that it holds nothing private, such as host names or addresses.
4. Follow the steps for your site below.

## VitePress

Put the graph in `public/graphs/`. Register the element in the theme:

```js
// .vitepress/theme/index.js
import DefaultTheme from 'vitepress/theme';
import { defineDotExplorer } from '@knowvah/dot-explorer/element';
import DotWorker from '@knowvah/dot-explorer/worker?worker';

export default {
  extends: DefaultTheme,
  enhanceApp() {
    defineDotExplorer({ createWorker: () => new DotWorker() });
  },
};
```

Tell Vue that the tag is not one of its components:

```js
// .vitepress/config.js
export default {
  vue: { template: { compilerOptions: { isCustomElement: (tag) => tag === 'dot-explorer' } } },
};
```

Then, in any page:

```html
<dot-explorer src="/graphs/network.gv" style="height: 600px">
  <a href="/graphs/network.gv">Download the graph</a>
</dot-explorer>
```

If your site has a `base`, such as `/docs/`, start both addresses with it.

## Docusaurus

Put the graph in `static/graphs/`. Register the element in a client module:

```js
// src/dot-explorer.js
import { defineDotExplorer } from '@knowvah/dot-explorer/element';

defineDotExplorer();
```

```js
// docusaurus.config.js
module.exports = {
  clientModules: ['./src/dot-explorer.js'],
};
```

Then, in an `.mdx` page:

```mdx
import useBaseUrl from '@docusaurus/useBaseUrl';

<dot-explorer src={useBaseUrl('/graphs/network.gv')} style={{ height: 600 }}>
  <a href={useBaseUrl('/graphs/network.gv')}>Download the graph</a>
</dot-explorer>
```

## Eleventy

Eleventy does not bundle scripts, so this uses esbuild (`npm i -D esbuild`):

```js
// eleventy.config.js
import * as esbuild from 'esbuild';

export default function (eleventyConfig) {
  eleventyConfig.addPassthroughCopy('graphs');
  eleventyConfig.on('eleventy.after', ({ directories }) =>
    esbuild.build({
      entryPoints: { site: 'src/site.js', 'dot-worker': '@knowvah/dot-explorer/worker' },
      outdir: `${directories.output}assets`,
      bundle: true, splitting: true, minify: true, format: 'esm',
    }),
  );
}
```

```js
// src/site.js
import { defineDotExplorer } from '@knowvah/dot-explorer/element';

defineDotExplorer({
  createWorker: () => new Worker(new URL('./dot-worker.js', import.meta.url), { type: 'module' }),
});
```

`splitting` keeps the viewer in files of its own, so pages without a graph do not
download it. Load the script in your layout, then use the element in any page:

```html
<script type="module" src="/assets/site.js"></script>

<dot-explorer src="/graphs/network.gv" style="height: 600px">
  <a href="/graphs/network.gv">Download the graph</a>
</dot-explorer>
```

## React

Call `defineDotExplorer` once, outside your components. With Vite, pass `createWorker`
as in [VitePress](#vitepress); with webpack, nothing is needed.

```tsx
import { useEffect, useRef } from 'react';
import { defineDotExplorer, type DotExplorerElement } from '@knowvah/dot-explorer/element';

defineDotExplorer();

export function Network({ onReady }: { onReady(): void }) {
  const explorer = useRef<DotExplorerElement>(null);
  useEffect(() => {
    const element = explorer.current!;
    element.addEventListener('ready', onReady);
    return () => element.removeEventListener('ready', onReady);
  }, [onReady]);
  return <dot-explorer ref={explorer} src="/graphs/network.gv" style={{ height: 600 }} />;
}
```

For TypeScript, describe the tag once:

```ts
// dot-explorer.d.ts
import type { DetailedHTMLProps, HTMLAttributes } from 'react';
import type { DotExplorerElement } from '@knowvah/dot-explorer/element';

declare module 'react' {
  namespace JSX {
    interface IntrinsicElements {
      'dot-explorer': DetailedHTMLProps<HTMLAttributes<DotExplorerElement>, DotExplorerElement> & { src: string };
    }
  }
}
```

## If it does not work

| You see | Cause and fix |
|---|---|
| Only what you put inside the element | It is not registered, or has not scrolled into view yet |
| "This graph has no positions" | Lay it out as in step 2 of [Every site](#every-site), and publish the new file |
| "The graph could not be downloaded" | Open the address in `src` in your browser. A missing `base` is the usual cause |
| "The graph could not be shown" | Listen for `error`: a syntax error has a `line`. Otherwise the worker may not have started; check the browser's console, then `createWorker` |
| "WebGL2 is not available" | The reader's browser has no GPU access. They still see what you put inside |

## What was tested

On 2026-12-22, each in Chromium:

| Site | Versions | How |
|---|---|---|
| VitePress | 1.6.4 | Build and dev server, [in CI](../../packages/explorer/test/browser/sites.test.ts) |
| webpack | 5.114 | Build, in the same tests |
| esbuild, strict content policy | 0.28 | [In CI](../../packages/explorer/test/browser/element.test.ts) |
| Docusaurus | 3 | Build and dev server, by hand |
| Eleventy | 3.1.8 | Build, by hand |
| React | 19 | esbuild build and type check, by hand |

Firefox, Safari, VitePress 2 and React 18 were not tested.
