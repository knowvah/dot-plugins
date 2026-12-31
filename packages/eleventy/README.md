# @knowvah/eleventy-plugin-dot

Render [Graphviz](https://graphviz.org/) **DOT** fenced code blocks to inline SVG
in [Eleventy](https://www.11ty.dev/) — **at build time**, no client JS — powered
by the pure-TypeScript [@knowvah/dot-engine](https://www.npmjs.com/package/@knowvah/dot-engine)
and the shared [`@knowvah/dot-core`](../core) render engine.

Eleventy is a static generator, so this plugin renders diagrams during the build
and embeds static `<svg>`. It hooks Eleventy's default markdown-it engine.

## Install

```bash
npm i -D @knowvah/eleventy-plugin-dot @knowvah/dot-engine
```

Requires **Eleventy 2.0+** (uses `amendLibrary`) with its default markdown-it
engine. `@knowvah/dot-engine` (`>=2.0.0`) is a peer dependency.

## Usage

```js
// eleventy.config.js
import eleventyPluginDot from '@knowvah/eleventy-plugin-dot';

export default function (eleventyConfig) {
  eleventyConfig.addPlugin(eleventyPluginDot, {
    // options (all optional)
    defaultEngine: 'dot',
    useCurrentColor: true,
  });
}
```

Then in any markdown file:

````md
```dot
digraph {
  rankdir=LR;
  parse -> layout -> render;
}
```
````

Include the styles once in your layout (copy into your assets, or pipe through
your CSS build): `@knowvah/eleventy-plugin-dot/style.css`.

## Options

Same as [`@knowvah/dot-core`](../core)'s `DotPluginOptions`: `renderLanguage`,
`mode` (`build` | `client`), `defaultEngine`, `wrapperClass`, `timeout`
(renders in a child process, so that a slow graph cannot stop the build),
`onError` (`panel` | `throw`), and `useCurrentColor` (theme-aware colors).
Per-block: `` ```dot engine=neato ``, `` ```dot no-render ``,
`` ```dot client ``.

No option makes a graph from someone else safe to show: the SVG is not
sanitized. Render trusted DOT only, or apply a Content-Security-Policy.

## Client mode

Build mode is the default (static SVG). For `` ```dot client `` blocks (or
`mode: 'client'`), the plugin emits a framework-neutral `<dot-diagram>` web
component that renders in the browser — register it once in your site's JS:

```js
import { defineDotDiagram } from '@knowvah/eleventy-plugin-dot/client';
defineDotDiagram();
```

## Very large graphs

For a graph too large to read as a picture, use the interactive
[`<dot-explorer>`](https://github.com/knowvah/dot-plugins/blob/main/docs/dot-explorer/websites.md#eleventy)
element: it pans, zooms and searches. It is a separate package, and needs JavaScript
and WebGL2 in the browser.

## Stability

As of **1.0**, this package follows [semantic versioning](https://semver.org/):
the documented public API is stable, and breaking changes will bump the major
version.

## License

MIT © Knowvah
