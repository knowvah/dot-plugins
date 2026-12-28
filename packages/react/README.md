# @knowvah/dot-react

A React **`<DotDiagram>`** component that renders Graphviz **DOT** to SVG in the
browser, powered by the pure-TypeScript
[@knowvah/dot-engine](https://www.npmjs.com/package/@knowvah/dot-engine) (via the shared
[`@knowvah/dot-core`](../core)). Use it in any React app — Next.js, Vite,
Docusaurus, etc.

## Install

```bash
npm i @knowvah/dot-react @knowvah/dot-engine
```

`react` and `@knowvah/dot-engine` (`>=2.0.0`) are peer dependencies.

## Usage

```tsx
import { DotDiagram } from '@knowvah/dot-react';
import '@knowvah/dot-react/style.css';

export function Example() {
  return (
    <DotDiagram
      dot={`
        digraph {
          rankdir=LR;
          parse -> layout -> render;
        }
      `}
      engine="dot"
      useCurrentColor
    />
  );
}
```

@knowvah/dot-engine is loaded lazily on first render. The component renders an empty
wrapper on the server and fills in the SVG on mount (client-side).

## Props (`DotDiagramProps`)

| Prop | Type | Default | |
| --- | --- | --- | --- |
| `dot` | `string` | — | Raw DOT source (required). |
| `engine` | `string` | `"dot"` | `dot` · `neato` · `fdp` · `sfdp` · `circo` · `twopi` · `osage` · `patchwork`, or `nop` · `nop1` · `nop2` (see below). |
| `wrapperClass` | `string` | `"dot-diagram"` | Wrapper class (error panel: `<class>-error`). |
| `useCurrentColor` | `boolean` | `false` | Remap black → `currentColor` for theme-aware diagrams. |

`nop`, `nop1` and `nop2` draw a graph that already has positions, such as the output of
`dot -Tdot`. Every node needs a `pos`. `nop2` also keeps the edge routes; the others draw
them anew. They need `@knowvah/dot-engine` 2.20 or later.

## Very large graphs

For a graph too large to read as a picture, use the interactive
[`<dot-explorer>`](https://github.com/knowvah/dot-plugins/blob/main/docs/dot-explorer/websites.md#react)
element: it pans, zooms and searches. It is a separate package, and needs JavaScript
and WebGL2 in the browser.

## Stability

As of **1.0**, this package follows [semantic versioning](https://semver.org/):
the documented public API is stable, and breaking changes will bump the major
version.

## License

MIT © Knowvah
