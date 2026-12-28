# @knowvah/dot-explorer

A browser viewer for large Graphviz DOT graphs. It shows graphs that have positions,
and can ask your code to lay out the others. It draws curves, shapes, fonts
and colors as Graphviz does, moves smoothly at any size, and has a search box, a details
panel and on-screen controls built in.

## Install

```bash
npm i @knowvah/dot-explorer @knowvah/dot-engine
```

`@knowvah/dot-engine` (`>=2.16.0`) is a peer dependency. What comes next is in
the [roadmap](https://github.com/knowvah/dot-plugins/blob/main/docs/dot-explorer/roadmap.md).

## In a web page

Steps for VitePress, Docusaurus, Eleventy and React are in
[the guide for websites](https://github.com/knowvah/dot-plugins/blob/main/docs/dot-explorer/websites.md).
In short, register the element once, in your site's browser script:

```js
import { defineDotExplorer } from '@knowvah/dot-explorer/element';

defineDotExplorer();
```

Then use it anywhere:

```html
<dot-explorer src="/graphs/network.gv" style="height: 600px">
  <a href="/graphs/network.gv">Download the graph</a>
</dot-explorer>
```

- The nodes need positions. Add them once, before you publish, with
  [a short script](https://github.com/knowvah/dot-plugins/blob/main/docs/dot-explorer/websites.md#every-site).
- It loads when it is about to scroll into view. The viewer and its worker are about
  310 KB compressed, plus your file.
- What you put inside shows until the graph is ready. If the graph cannot be shown, it
  stays, below a short message.
- The wheel and touch scroll the page until the reader clicks the graph.
- Its buttons to move and zoom can be dragged to another corner, which is kept in the
  browser's local storage. `controls="off"` leaves them out.
- It is 500 px high unless you set a height. Your page's styles do not reach inside it.
- Removing it stops the download, ends the worker and frees the GPU memory. Changing
  `src` opens the other file.

| Event | `event.detail` |
|---|---|
| `ready` | `nodes` and `edges`: how many there are |
| `error` | `reason`: `no-src`, `no-webgl`, `download`, `needs-layout` or `failed`. A syntax error also has `line` and `column` |

Neither ever holds text from the file. They do not bubble, so listen on the element.

### The element's worker

webpack 5 and Vite's production build find the worker by themselves. In other cases,
pass `createWorker`:

- **Vite and VitePress**, because the dev server does not find it:

  ```js
  import DotWorker from '@knowvah/dot-explorer/worker?worker';

  defineDotExplorer({ createWorker: () => new DotWorker() });
  ```

- **esbuild and others**: build `@knowvah/dot-explorer/worker` as a file of its own,
  then give its address:

  ```js
  defineDotExplorer({
    createWorker: () => new Worker('/assets/dot-worker.js', { type: 'module' }),
  });
  ```

A content policy needs `worker-src 'self'`, and `connect-src` for the graph file. For SVG
images inside a graph file it also needs `img-src blob:`. Without it, only those are missing.

## Use it from code

```ts
import { createExplorer } from '@knowvah/dot-explorer';

declare const WORKER_CODE: string; // see "The worker"

const explorer = createExplorer(document.getElementById('graph')!, {
  createWorker() {
    const url = URL.createObjectURL(new Blob([WORKER_CODE], { type: 'text/javascript' }));
    try {
      return new Worker(url);
    } finally {
      URL.revokeObjectURL(url);
    }
  },
  onError: (error) => console.error(error), // failures after a graph has opened
});

const result = await explorer.open(await file.arrayBuffer());
```

- The container needs a size of its own; the viewer fills it.
- `open` takes over the buffer, so it is empty afterwards. It does not throw for a
  bad file. `result.status` is one of:

  | Status | Meaning |
  |---|---|
  | `ready` | The graph is on screen |
  | `needs-layout` | Some nodes have no position, and you gave no `layout` |
  | `cancelled` | `cancel()`, `dispose()` or a newer `open` stopped it |
  | `error` | The file could not be shown. Syntax errors have a `line` and `column` |

- To open files without positions, pass `layout` with the file. It is called only if a
  position is missing, and returns the same graph as DOT text with positions. Return
  `xdot` to get the [exact drawing](#what-is-drawn). The viewer
  shows the time and a Cancel button. Run the layout where it cannot block your page:

  ```ts
  await explorer.open(bytes, { layout: (signal) => layOutOnMyServer(text, signal) });
  ```

- If your page scrolls, set `clickToActivate: true`. The wheel and touch then move the
  page until someone clicks the graph, and again after they click elsewhere.
- Call `dispose()` when you are done. It ends the worker and frees the GPU memory.
- The on-screen controls start in the lower right. Set `controlsCorner` for another corner,
  or `controls: false` to leave them out. `onControlsMoved` tells you where the user puts
  them, so that you can keep it. They hide where the viewer is lower than 260 pixels.

### Moving around

| To | Do this |
|---|---|
| Move | Drag, or hold an arrow key. `Shift` is faster |
| Zoom | Scroll, pinch, or hold `+` or `-` |
| See the whole graph | Press `0` |
| Turn Focus on or off | Press `F` |
| Do any of these with the mouse or by touch | Use the on-screen controls |

If the user prefers less motion, keys move in steps instead.

### Focus

Focus keeps detail around one node and merges distant nodes into dots, so that a large graph
fits on the screen. A larger dot holds more nodes.

- It starts at the selected node, or else at the one nearest the middle.
- Click a node to move the focus to it. Click a dot to move the focus to a node inside it.
- Stepping through search matches moves the focus too. A dot is highlighted if it holds a match.
- Edges are straight lines. In a directed graph they have arrowheads between nodes that are not
  merged. Lines to a dot have none, because they may stand for edges in both directions.
- Clusters and the background are hidden.
- The first use of a large file takes a moment to prepare.

### What is drawn

- **`xdot` files** look as in Graphviz's SVG. Make them with `dot -Txdot`, or with
  `render(graph, 'xdot')` from dot-engine.
- **Files with only positions**, as `-Tdot` writes, get plain ovals and boxes with their
  colors and labels, and the curves stored in the file.
- **More than 4,000 items in view** show as an overview with every curve and node. Text and
  arrowheads appear as you zoom in.
- **Clusters, the background and the graph's own label** are drawn behind the rest, also in
  the overview. A page turned on its side, as with `rotate=90`, is turned here too.
- **Images whose data is in the file** are drawn: PNG, JPEG and SVG. Each is an attribute of
  the graph, such as `_image_0_="data:image/png;base64,…"`, and an `I` step draws it by that
  name. The overview leaves them out.
- **Not drawn:** all other images, such as a path or a URL, because the explorer loads
  nothing that a file asks for. Nor is a single image of more than 16.8 million pixels.

### Search and details

| To | Do this |
|---|---|
| Open the search | Press `Ctrl+F`, `Cmd+F` or `/`, or use the Search button |
| Search names and all attribute values, ignoring case | Type some text |
| Search one attribute | Type `HOST=example` |
| Step through the matches | `Enter` and `Shift+Enter`, or the arrow keys |
| Close the search | `Escape` |
| See the attributes of a node or an edge | Click it. Click an empty spot to clear |

- Every match is highlighted. The list shows the first 100, with the full count.
- The shortcuts work while the viewer has the focus, so your page keeps its own
  `Ctrl+F` elsewhere. To make them work at once, focus the element with
  `role="application"` inside the container.
- Opening another file keeps the search text and searches again.
- There are no functions for searching or selecting from code yet.

### The worker

Parsing runs in a worker that you bundle, because each host loads workers in its
own way. It uses `@knowvah/dot-engine` (EPL-2.0), which you install yourself. With
esbuild, embed the worker in your page as text:

```js
import * as esbuild from 'esbuild';

const worker = await esbuild.build({
  entryPoints: ['@knowvah/dot-explorer/worker'],
  bundle: true, minify: true, format: 'iife', write: false,
});
await esbuild.build({
  entryPoints: ['main.ts'],
  bundle: true, minify: true, format: 'esm', outfile: 'dist/main.js',
  define: { WORKER_CODE: JSON.stringify(worker.outputFiles[0].text) },
});
```

A page with a content policy needs `worker-src blob:`, and `img-src blob:` to draw SVG
images that are inside a file. It does not need `unsafe-eval`, `unsafe-inline` or network
access.

## Tested sizes

| Graph | Nodes | Edges |
|---|---:|---:|
| `4elt.gv` | 15,606 | 45,878 |
| `world.gv` | 148,201 | 148,200 |

Nothing larger has been tested. Speeds are in
[bench/results/m2.md](bench/results/m2.md).

## Troubleshooting

| Problem | Cause and fix |
|---|---|
| The view stays blank, or luma.gl reports more than one version | Your bundle has two copies of `@luma.gl/core`. Run `npm ls @luma.gl/core` and make every package use the same version |
| "WebGL2 is not available here" | The browser, a remote desktop or a virtual machine has no GPU access. Turn on hardware acceleration, or show the graph as SVG |
| The tab crashes on a very large file | It ran out of memory. `world.gv` (16 MB) needs more than 1 GB for the whole browser |

## Work on it

Run these from the repository root.

| Command | What it does |
|---|---|
| `pnpm --filter @knowvah/dot-explorer page` | Serves a local page to drop files on |
| `pnpm --filter @knowvah/dot-explorer test` | All tests, including those in a real browser |
| `pnpm --filter @knowvah/dot-explorer baselines` | Redraws the screenshot baselines in a container (needs Docker). `--check` compares instead |
| `pnpm --filter @knowvah/dot-explorer bench` | Measures speed; see below |

### Measuring speed

The benchmark needs Chrome, a GPU, a quiet machine, and `4elt.gv` and `world.gv`
from the Graphviz source, in `share/examples`:

```sh
DOT_EXPLORER_GRAPHS_DIR=~/graphviz/share/examples pnpm --filter @knowvah/dot-explorer bench --wait
```

It opens each graph five times and follows a fixed 10-second path of panning and
zooming. Then it times searches and clicks, and follows the path again with every node
highlighted. Keep the window visible.

- It refuses to start at a system load of 4 or more. `--wait` waits up to 30
  minutes for the load to drop.
- It fails, and saves nothing, if a target is missed or a number is more than 20%
  worse than last time.
- `--trial` runs each graph once at any load and saves nothing. Use it to check that
  the benchmark works.
