# Design

## Purpose

The DOT preview draws static SVG. A 15,606-node graph becomes a 13 MB SVG with
about 61,000 `<g>` elements, which is too slow to use. The explorer is for people
who already use our plugins and open a graph that size.

In version 1 a user can:

1. See the whole graph, and pan and zoom smoothly.
2. Find nodes by name or attribute value and jump to a result.
3. Select nodes or edges and read their attributes.
4. See the graph as Graphviz draws it, once zoomed in far enough to read it.

Version 2 adds the topological fisheye: full detail around a chosen node, with
distant nodes merged into coarser clusters.

**Out of scope:** 3D, editing, `gvpr` scripts, Smyrna's settings dialogs, images
from outside the file, replacing the SVG preview for normal diagrams, and making the
layout engines faster (a separate workstream).

## Targets

Reference machine: Apple M2 Max with 96 GB, otherwise idle.

| | `4elt.gv` | `world.gv` |
|---|---|---|
| Nodes / edges | 15,606 / 45,878 | 148,201 / 148,200 |
| First view | within 2 s | within 8 s, with progress shown |
| Pan and zoom | 60 fps | at least 30 fps |
| Picking and search | within 100 ms | within 100 ms |
| Host | does not crash | does not crash |

## What we measured

Node 25.2.1, dot-engine build of 2026-11-11, single runs on 2026-12-12. These
came from throwaway scripts. M0 then measured parsing in Chrome: 0.3 s for
`4elt.gv` and 2.4 s for `world.gv`. See the [M0 findings](m0-findings.md).

| | `4elt.gv` | `world.gv` |
|---|---:|---:|
| Parse | 0.4 s | 3.2–4.0 s |
| Heap kept by the parsed graph, after garbage collection | 59 MB | 329 MB |
| Heap right after parsing, before garbage collection | 131 MB | 1,211 MB |
| Extract typed arrays and attribute columns | 89 ms | 141 ms |
| Positions and edge indices to transfer | 0.5 MB | 2.4 MB |
| Total heap once the parsed graph is dropped, attributes kept | 10 MB | 17 MB |
| Slowest attribute search tried | 7 ms | 19 ms |
| Build a spatial index of nodes (Flatbush) | 42 ms | 76 ms |
| One nearest-node lookup | 0.02 ms | 0.03 ms |

- `world.gv` also parses with Node's old-space heap capped at 1 GB.
- One `world.gv` parse took 17 s while other jobs were using the machine heavily.
  Repeat runs took 3.4–4.0 s. Benchmarks must record machine load; see
  [testing.md](testing.md#performance).
- The comment at the top of `world.gv` says 87,931 nodes. The file has 148,201,
  and every one has a position.

The main conclusion: parsing dominates the time to open. Extraction, search and
picking are already well inside the targets.

## Architecture

```plantuml
@startuml
skinparam componentStyle rectangle

package "dot-plugins (MIT)" {
  [dot-vscode\npreview + explorer panel] as vscode
  [Layout process\none per layout] as layout
  [Test page] as page
  package "@knowvah/dot-explorer" {
    [Viewer API\ncreateExplorer()] as api
    [Data worker\nparse, columns, search] as data
    [View logic (pure)\ncamera, picking, labels] as logic
    [Renderer\ndeck.gl + label canvas] as render
  }
}

package "dot-engine (EPL-2.0)" {
  [parse + read API] as read
  [layout engines] as engines
  [topfish] as topfish
}

vscode --> api : sends file bytes
vscode --> layout : lay out, or kill
page --> api : sends file bytes
api --> data : open, search, attributes
api --> logic : camera and pointer state
logic --> render : what to draw
data --> read : one linear pass
layout --> engines : runs
data ..> topfish : fisheye
@enduml
```

### Package boundaries

| Package | Holds | Must not hold |
|---|---|---|
| `@knowvah/dot-engine` | Parser, read API, layouts and `./topfish` | Anything about rendering to a screen |
| `@knowvah/dot-explorer` (`packages/explorer`, MIT) | Workers, view logic, renderer, search box and details panel | IDE code, or code derived from `lib/topfish` |
| `dot-vscode` | Panel, commands, when to offer the explorer | Graph logic |

Two automated checks enforce this:

- Explorer source may not import `vscode`.
- View logic is type-checked without the DOM library, so it cannot touch the page
  or the GPU.

### From file to screen

```plantuml
@startuml
actor User
participant "VS Code host" as host
participant "Viewer\n(webview)" as view
participant "Data worker" as data
participant GPU

User -> host : Open in Explorer
host -> view : file bytes (ArrayBuffer)
view -> data : transfer bytes
data -> data : parse
data -> data : copy positions, edges, attributes
data -> data : drop the parsed graph
data -> view : transfer typed arrays
view -> GPU : upload once
view -> User : whole graph, fitted

User -> view : search "verizon"
view -> data : query
data -> view : matching node indices
view -> User : highlight all, jump on Enter
@enduml
```

### Viewer API

As built. The search box and the details panel are part of the viewer, so M4 added
nothing here. `search`, `select` and `focus` will be added when a host needs them.

```ts
function createExplorer(container: HTMLElement, options: ExplorerOptions): Explorer;

interface ExplorerOptions {
  /** The host supplies workers, because each host has its own loading rules. */
  createWorker(kind: 'data'): Worker;
  /** The wheel and touch move the page until the reader clicks the explorer. Default `false`. */
  clickToActivate?: boolean;
  /** A failure after `open` has returned, such as a WebGL context that cannot be rebuilt. */
  onError?(error: Error): void;
}

interface Explorer {
  /** Takes ownership of `source`: the buffer is transferred to a worker. */
  open(source: ArrayBuffer, options?: OpenOptions): Promise<OpenResult>;
  cancel(): void;
  dispose(): void;
}

interface OpenOptions {
  /** Called once if any node has no position. Resolves with the same graph as DOT text with positions. */
  layout?(signal: AbortSignal): Promise<ArrayBuffer>;
}

type OpenResult =
  | { status: 'ready'; nodes: number; edges: number }
  | { status: 'needs-layout'; nodes: number; positioned: number }
  | { status: 'cancelled' }
  | { status: 'error'; message: string; line?: number; column?: number };
```

### On websites

`<dot-explorer src="graph.gv">` wraps the viewer for web pages
([guide](websites.md)). It lives in `@knowvah/dot-explorer/element`, not in the site
plugins, so that their users do not install deck.gl for nothing.

- **The site's bundler builds the worker.** A ready-made one would put dot-engine code
  (EPL-2.0) into this MIT package. Vite's dev server moves the element's code without
  its worker, so there the site imports the worker itself.
- **A shadow root** keeps the site's styles out of the explorer. Its own styles use
  `adoptedStyleSheets`, which a strict content policy allows.
- **Keys stay inside.** Outside a shadow root, typing seems to come from the element
  and not from a text box, so a site's `/` shortcut would fire. Keys typed in the search
  box, or used by the explorer, stop at the element.
- **No React component.** React uses the element directly.

## Files without positions

Most files our users open will have no positions, so they need a layout first.

In VS Code the explorer lays them out by itself, with dot-engine and the engine that the
preview would use. On websites, authors add positions before publishing. We never send
people to native Graphviz.

```plantuml
@startuml
participant "Viewer\n(webview)" as view
participant "Extension host" as host
participant "Layout process" as process

host -> view : the file
view -> view : parse: positions are missing
view -> host : lay-out
host -> process : start, then send the file and engine
process -> process : layout, then write xdot
process -> host : the xdot text
host -> process : kill
host -> view : laid-out
view -> view : parse and draw
@enduml
```

- **A process, not a worker thread.** In VS Code's runtime, a thread that runs out of
  memory ends the whole extension host. A process ends alone. Both can use about 4 GB.
- **A stack of 2 GB.** Some engines call themselves once per node along a path. With the
  usual 1 MB, `circo` and `fdp` failed on a chain of 20,000 nodes, and on `4elt.gv`. Only
  a thread can have a larger stack, so the layout runs in one inside its process. Only
  what is used takes memory.
- **`xdot`, not plain DOT.** It is DOT text with the exact drawing of every node and edge,
  so the explorer looks like the preview. It is about three times larger.
- **The viewer only asks.** Its `open` takes an optional `layout` function from the host.
  The package stays free of dot-engine's layout code, which has another license.
- **It starts by itself.** Elapsed time and Cancel make a warning first unnecessary.
- **The limit is 2 hours.** The preview keeps its own, shorter one.
- **All or nothing.** If only some nodes have positions, all are laid out.
- **No percentage.** dot-engine has no progress or cancel hook, so we cancel by killing
  the process.
- **Details show a little more.** Layout adds attributes such as `width`, and nodes can
  come back in another order.

Seconds of processor time for each layout, on 2026-12-23, with dot-engine 2.14.4 in Node
26 on an M-series Mac that was busy with other work. The first three graphs are random
trees with 30% extra edges.

| Nodes | `patchwork` | `osage` | `twopi` | `sfdp` | `neato` | `dot` | `circo` | `fdp` |
|---|---:|---:|---:|---:|---:|---:|---:|---:|
| 1,000 | 0.3 | 0.6 | 1.2 | 5.4 | 14 | 3.8 \* | 55 | 161 |
| 3,000 | 0.6 | 1.4 | 11 | 19 | 120 | 77 \* | over 900 | over 900 |
| 10,000 | 1.2 | 4.9 | 344 | 72 | over 900 | over 900 | over 900 | over 900 |
| 15,606 (`4elt.gv`) | 2.3 | 58 | 121 | 183 | 157 | over 900 | see below | see below |

Runs were stopped at 900 s. `circo` and `fdp` ran out of stack on `4elt.gv`, before the
stack was made larger; how long they need now is not known. `dot`, the default engine,
is one of the slowest on large graphs.

\* Measured again on 2026-12-27 with dot-engine 2.21.3, on new random graphs of the same
kind. Each is the middle of three graphs: 3.1 to 7.9 s at 1,000 nodes, and 36 to 196 s at
3,000. The time for `dot` depends heavily on the graph. When the extra edges all pointed
away from the root, 3,000 nodes took 4.3 to 6.7 s (in Node 25).

## Decisions

### 1. Reading the graph

**Choice:** add a small read-only view to `@knowvah/dot-engine/api`. The model
classes stay private.

| Option | For | Against |
|---|---|---|
| **Read-only view** | Small promise to keep; internals can change | New API to design |
| Publish `Graph`, `Node`, `Edge` | No new code | Freezes the internals of a C port; exposes quadratic `outEdges()` |
| Emit JSON and parse it again | Nothing new to support | A second large copy in memory |

```ts
function readGraph(graph: Graph): GraphReader;

interface GraphReader {
  readonly directed: boolean;
  readonly nodeCount: number;
  readonly edgeCount: number;
  nodes(): Iterable<NodeView>;
  edges(): Iterable<EdgeView>;
}
interface NodeView {
  readonly index: number;
  readonly name: string;
  attributes(): Iterable<AttributeView>;
  /** The `pos` in the file, y up, in points. Null if absent or malformed. */
  position(): { x: number; y: number } | null;
}
interface EdgeView {
  readonly index: number;
  readonly tail: number; // node index
  readonly head: number; // node index
  attributes(): Iterable<AttributeView>;
}
interface AttributeView { key: string; value: string; html: boolean }
```

- **Linear by design.** Edges refer to nodes by index, and there is no
  per-node edge lookup to misuse.
- **Defaults are resolved.** Edges already carry inherited defaults after
  parsing. Nodes do not, so the reader applies the same rule as the internal
  `nodeAttr`.
- **HTML labels are flagged,** so a viewer can show them as text.
- **Versioning:** additive, so a minor release. The explorer then requires that
  version or later. An ADR goes in `dot-engine/docs/adr/`.

### 2. Data model

**Choice:** a data worker parses the file, copies what we need, then drops the
parsed graph.

- Positions (`Float32Array`) and edge indices (`Uint32Array`) are transferred to
  the viewer.
- Attributes stay in the worker, one column per attribute: a single joined string
  plus an array of offsets. Search scans a lowercase copy. The details panel asks
  for one item at a time. One worker does all of this. Its heap falls back to 11 MB
  within 30 seconds of loading `world.gv`, so a second one would save nothing.
- For `world.gv` this leaves 17 MB of heap instead of 329 MB.
- Positions are centred and scaled before conversion to 32-bit floats, so deep
  zoom stays steady. The details panel shows the file's original `pos` text.

Rejected: attributes on the UI thread, which copies megabytes the view rarely
needs; and keeping the parsed graph, which costs about 20 times the memory.

**Where it runs in VS Code:** in the webview, the same as on the test page, so
there is one code path. M0 opened `world.gv` in a webview without a crash. If other
machines cannot hold it, parsing can move to a Node worker in the extension host,
which already renders that way.

### 3. Renderer

**Choice:** deck.gl, decided on 2026-12-12 after M0. Our own WebGL2 renderer is the
fallback if deck.gl proves awkward for labels, picking or the fisheye.

All four candidates met both frame-rate targets, so speed did not decide it.
deck.gl has by far the most users and contributors, and needs less of our code than
our own renderer. Bundle size was not counted against it. To keep the fallback
cheap, deck.gl stays behind a small interface inside the viewer. Evidence and
workarounds are in the [M0 findings](m0-findings.md).

Versions are from npm on 2026-12-12. Sizes are what each candidate added to the
same page in M0, minified and gzipped.

| Candidate | Version | License | Size | Notes |
|---|---|---|---:|---|
| **deck.gl** (chosen) | 9.4.2 | MIT | 243.5 KB | Takes typed arrays; text and picking built in; needs our code to recover from a lost WebGL context |
| Raw WebGL2 (fallback) | — | — | 4.5 KB | We write picking and labels |
| sigma, with graphology | 4.1.0 | MIT | 113.0 KB | Labels and picking built in; needs its own graph object on the UI thread |
| @cosmos.gl/graph | 3.6.1 | MIT | 221.3 KB | Takes typed arrays; the simulation can be turned off; does not recover from a lost WebGL context |

Not tested further:

- **pixi.js 8.23.0:** its core generates code at run time, which our content
  policy forbids without an extra module, and it offers nothing specific to graphs.
- **regl 2.1.1:** last published in November 2024.
- **ogl 1.0.11:** last published in January 2025.

**Rule used:** drop any candidate that misses a frame-rate target, or
fails in a VS Code webview under our content policy. Of those left, prefer a
library only if it removes more code than it adds in workarounds. M0 tested the
policy by running each candidate, not by searching its source.

### 4. Edges

**Changed on 2026-12-23:** curves, as stored in the file. Version 1 drew straight lines.
An edge without a curve is still a straight line. How they are drawn is in
[the next section](#the-real-drawing).

### The real drawing

**Choice:** two layers, decided on 2026-12-23.

| | Overview | Exact drawing |
|---|---|---|
| Shown | More than 4,000 items in view | Otherwise, so small graphs start with it |
| Drawn by | The graphics card, through deck.gl | A 2D canvas |
| Shows | Every curve, and every node as an oval or a box | Every step in the file. Images only if their data is in it |
| Data | In the page all the time | Fetched from the worker around the view; the oldest are dropped |

- **The limit of 4,000** was measured: 3,700 shapes take 6 ms to draw, so moving stays at
  60 fps.
- **Checked against the preview.** [A test](../../packages/explorer/test/browser/preview.test.ts)
  draws the SVG and the explorer in one browser and compares them. Of Graphviz's 61 sample
  files, all 61 match, apart from images in other files.
- **Colors are the preview's.** Graphviz and the web disagree on `green`, `gray`, `grey`,
  `maroon` and `purple`. The preview shows the web's, so the explorer does too.
- **Files without drawing steps** get plain ovals and boxes. If those would overlap, as in
  `world.gv`, the graph is spread out until neighbors fit.
- **The page and its clusters** lie behind both layers, on the 2D canvas. Up to 1,000 are
  drawn: the largest in view, and none under 3 pixels. They are few, so they are sent to the
  page with the scene. Reading them needs dot-engine 2.15.0.
- **Two things are not in the file's steps,** so the explorer adds them as the preview does:
  the margin around the page, and turning a page on its side.

### Images

Only images whose data is in the file are drawn. The format is the one of plantuml-engine's
ADR-004: each image is an attribute of the graph, `_image_<n>_`, with a `data:` URI, and `I`
steps use that name. So a repeated image is stored, sent and decoded once, and steps stay
short.

- **A name is only looked up, never loaded.** A URL, a path or a `data:` URI in the step
  itself finds nothing, and the step is skipped.
- **The worker unpacks them** and reads their size from the header, so neither blocks the
  page. It drops what is not a PNG, JPEG or SVG, and any image over 4,096 × 4,096 pixels.
- **Decoding starts when an image is first in view.** The rest is drawn at once, and all of
  it again when the image is ready. A broken image is skipped.
- **At most 128 MB is kept,** decoded. Images out of view make room for new ones. If those in
  view do not fit together, some are left out.
- **An SVG becomes a picture once,** with 512 pixels on its longer side. It is read by an
  image element, which runs no scripts and loads nothing. That takes `img-src blob:` in the
  page's content policy. PNG and JPEG need nothing.

### Moving around

- **Keys glide** while held, by time and not by frame, so they are equally fast on any
  screen. Readers who prefer less motion get steps.
- **On-screen controls** serve those without a wheel or a keyboard. They sit in a corner the
  user chooses, and the panels make room. The host keeps the corner: VS Code in the
  extension's storage, `<dot-explorer>` in the browser's.

### Focus: the fisheye

**Choice, approved 2026-12-23:** with Focus on, the graph is shown around one node. Nodes near
it stay as they are. Those far away merge into dots, the larger the more they hold.

- **dot-engine works out what merges and where it goes;** the explorer only shows it. The
  worker prepares this on first use, so files that are only looked at open no slower.
- **The worker sends pieces:** nodes that are together both before and after a change. Each has
  a start and an end, so the page moves them without knowing how the fisheye works.
- **On the page, dots are a small graph of their own.** The layers, exact drawing, picking and
  labels are the same as for a file. A node that has not merged keeps its drawing, moved to
  its new place.
- **Edges are straight,** because the curves in the file no longer fit. Each pair of dots gets
  one line, and only dots can be clicked. Clusters and the background are hidden.
- **Arrowheads only between nodes that have not merged,** at one end or both. A line to a
  merged dot may stand for many edges, in both directions. The heads are always plain:
  `arrowhead`, `arrowsize` and `dir` are ignored.
- **Changes take 0.45 seconds,** or none for readers who prefer less motion.
- **One focus at a time, and no settings:** Smyrna's defaults are used.

### 5. Picking and labels

**Picking.** A Flatbush spatial index (4.10.0, ISC, 3 KB gzipped), built in the
worker and transferred.

- Nodes: the nearest one within a few pixels of the cursor. A node wins over an edge.
- Edges: a second index of edge bounding boxes, then exact distance to each line.
- Rejected: reading back a GPU picking buffer, which stalls the GPU and cannot be
  tested without one.

**Labels.** The exact drawing has its own text. These are for the overview: beside nodes that
have room for it, and otherwise only for matches and the selection. Drawn as text on a 2D canvas above the graph, so no file content ever
becomes HTML.

1. Query the index for nodes on screen. Draw nothing if there are too many to
   read.
2. Rank them: selected, then search results, then by edge count.
3. Place labels in that order, skipping any that would overlap.

### 6. Where the code lives

**Choice, accepted 2026-12-12:**

- The viewer is `packages/explorer` in `dot-plugins`, MIT, published as
  `@knowvah/dot-explorer`.
- Each host has a package of its own around it: `packages/vscode`, and since 2026-12-28
  `packages/jetbrains`. Nothing of either is in the viewer.
- The fisheye is an entry point of dot-engine, `@knowvah/dot-engine/topfish`,
  not a separate package. dot-engine is already EPL-2.0, already ports Graphviz C
  with tests against the C output, and holds the Delaunay code.

**License notices.** The `.vsix` ships `THIRD_PARTY_NOTICES.txt`, which the build
writes from what was actually bundled. The maintainer approved the wording for
dot-engine (EPL-2.0). The build fails if a package has no license file or one we
have not allowed. Seven `@loaders.gl` and `@math.gl` packages leave their license out
of npm, so `packages/vscode/build/licenses/` holds copies for those exact versions.
A package's own `THIRD-PARTY-NOTICES.md` is included too, because dot-engine bundles
Delaunator (ISC) for the fisheye.

### 7. Switching from the SVG preview

**Choice:** always available as a command, and offered in two cases. It never
switches by itself.

| Trigger | Why |
|---|---|
| The command **DOT: Open in Explorer** | The user knows their graph is large |
| The file is 500 KB or larger | Known at once, without parsing |
| The SVG preview timed out | The preview has just failed |

- The offer is a normal VS Code notification with one button, shown at most once
  per file per session.
- The size offer appears when the file becomes the active editor. Both triggers share
  the one offer.
- Node count would be a better signal, but needs a parse first. 500 KB is still a
  guess: M3 kept it, and user feedback can move it. `4elt.gv` is 1.3 MB.
- VS Code does not share files over 50 MB with extensions, so the command shows a
  message instead.

## VS Code webview

The SVG preview keeps `enableScripts: false` and its current policy. The explorer
is a separate panel with its own narrow policy:

```
default-src 'none';
script-src 'nonce-<random>';
worker-src blob:;
img-src blob:;
style-src 'nonce-<random>';
```

- **Workers.** VS Code allows webview workers only from `blob:` or `data:` URLs,
  with no `importScripts` or `import()`
  ([webview guide](https://code.visualstudio.com/api/extension-guides/webview)).
  Each worker is built as a single file and embedded in the main script as text,
  so the policy needs no `connect-src`. The main script is loaded from the
  extension's `dist` folder, with the nonce.
- **Images.** `img-src blob:` is only for SVG images inside a file. A page can make a `blob:`
  address only from data it already has, so this lets nothing in from outside.
- **Sending the file.** The host posts the open document's text as an
  `ArrayBuffer`. VS Code's API docs say these are transferred efficiently for
  extensions targeting 1.57 or later; ours targets 1.150.
- **Edits.** Typing does not re-parse the file. The viewer shows "File changed"
  with a reload button.
- **Hidden tabs.** We keep the panel's state when hidden, although VS Code warns
  that this costs memory, because reopening `world.gv` would take seconds. In M3 it
  cost roughly 200 MB for either graph, in
  [one run each](../../packages/vscode/bench/results/m3.md). An earlier trial of
  `world.gv` gave about 440 MB, so treat this as an estimate.
- **Logging.** The "DOT Explorer" output channel says how long sending took, and what
  went wrong. It never gets file contents, so it leaves out the text of a syntax
  error.

## JetBrains embedded browser

The JetBrains plugin shows the same viewer in JCEF, the Chromium that JetBrains IDEs
embed. A JetBrains IDE has no Node, so everything JavaScript runs in that browser,
including the layout of a file without positions. A trial plugin measured it before
anything was built: IntelliJ IDEA 2026.3 with Chromium 150, Apple M2 Max, 120 Hz
display, two passes on 2026-12-28. The trial's source and raw results are in
[plans/dot-jetbrains/spike](../../plans/dot-jetbrains/spike).

| Check | Result |
|---|---|
| WebGL2 | Yes, on the GPU (ANGLE on Metal), with no performance caveat |
| Content policy as a response header | No violations; `blob:` workers start |
| Rendering mode | Always off-screen: the browser runs in a process of its own, and a request for a windowed browser is ignored |
| `4elt.gv` | Bytes in 8–13 ms, first view 0.52–0.95 s, 118.6–118.9 fps, slowest 1% of frames 8.5 ms |
| `world.gv` | Bytes in 56–58 ms, first view 2.9–3.0 s, 117.9–118 fps, slowest 1% of frames 16.7 ms |
| Stack depth, plain frames | Worker 5,303; page 10,300; Node 25 main thread 10,302 |
| Layout in a `blob:` worker | sfdp, 1,000 nodes: 0.59 s (Node 0.60 s). dot on a chain of 5,000: 1.3 s (1.0 s); 20,000: 6.2 s (5.3 s); 50,000: 23.8 s (27.2 s) |
| Memory | 5 GB of buffers in a worker. Heap limit 3,760 MB. After about 125 million small objects the page's process ends |
| Page to plugin | A message of 5 MB arrived. Strings only |

What follows from it:

- **Off-screen rendering sets the frame rate.** The page is drawn at a rate the IDE
  chooses, not at the display's. 2026.3 chooses 120 frames a second. 2026.2 starts at
  Chromium's default of 30 and ignores its own setting for it: `4elt.gv` moved at exactly
  30.0 fps there and missed its target. The plugin now asks each of its browsers for
  120 where it has less, and the same file moves at 118.8 fps. A rate set in the IDE's
  registry wins.
- **Layout runs in a worker in the page,** where VS Code starts a Node process. It runs
  the same dot-engine and is as fast as Node. Ending the worker is how Cancel works.
- **Half the stack.** A worker's call stack is about half as deep as Node's main thread.
  A graph that needs very deep recursion, such as a very long chain, may be laid out in
  VS Code and fail here. The plugin's README says so.
- **The heap limit** is 3,760 MB, set by the browser, where the VS Code layout process
  has 4 GB. Typed arrays do not count against it.
- **The crash is the out-of-memory signal.** A layout that runs out of memory raises no
  error that the page could catch: the page's process ends. The plugin then shows the
  message VS Code shows for a layout out of memory and loads the page again. A process
  that ends while a file opens, or within 5 seconds of drawing it, counts against that
  file, and the plugin stops reopening it. The IDE starts its browser with site isolation
  off, so two pages may share a process, and a crash may take another tab's page with it.
- **The policy is a response header.** The pages are answered by a request handler at a
  fixed `https:` origin inside the IDE. No port is opened. The explorer's policy is the
  one above with `connect-src 'self'` added, because the page fetches the file as bytes
  from that handler: 8–13 ms for `4elt.gv` and 56–58 ms for `world.gv`. Messages are JSON
  strings and never carry the file.
- **Hidden tabs** keep their browser, for the same reason as in VS Code.
- **Logging** goes to the IDE's log under `#com.knowvah.dot`, in one-line messages like
  those of the VS Code channel. It never gets file contents.

The plugin as it ships was then measured in IntelliJ IDEA 2026.2 and 2026.3.2; see the
[roadmap](roadmap.md#jetbrains). Its release check repeats that in both, because CI has
no large graphs and no GPU and so measures no speed.

## Security and cleanup

- Names, labels and attribute values are shown as text, never as HTML.
- `image` and `URL` values are shown but never fetched or opened automatically. Images are
  drawn only from data inside the file.
- No `unsafe-eval`. The viewer uses no network. `<dot-explorer>` downloads only its
  `src` and its own code.
- The element's events never contain text from the file.
- Parsing and layout never run on the UI thread, and both can be cancelled.
- A layout's process ends with the panel, with VS Code, and within about a second if the
  extension host crashes.
- What the user searches for, and what the details panel shows, is never logged.
- `dispose()` ends the workers, releases GPU buffers and the WebGL context, and
  removes listeners.
- If the WebGL context is lost, the viewer rebuilds it from the arrays it holds.
  If WebGL2 is unavailable, it says so and suggests the SVG preview.

## Risks

| Risk | Effect | What we do |
|---|---|---|
| **Files without positions are slow to lay out** | Most users' first experience is a wait | Elapsed time, Cancel and a choice of engines since M5; faster layout is a separate workstream |
| **A webview cannot hold `world.gv`** | Crash on open | Did not happen in M0: all of VS Code peaked at 2.7 GB. Smaller machines are untested; fall back to parsing in the extension host |
| **WebGL2 missing in some webviews** | No viewer | Worked in local VS Code and from a Dev Container in M3. The viewer shows a clear message |
| **Remote sessions send the file over the network** | Slow open | [Worked from a local Dev Container](../../packages/vscode/bench/results/m3-remote.md) in M3. Not tested over a real network |
| **The fisheye's triangulation is too slow** | `world.gv` would take minutes to prepare | Solved in M6: it takes 0.58 s. See below |
| **deck.gl gets in the way later** | Rework in the viewer | Keep it behind a small interface; our own WebGL2 renderer met the same targets in M0 |
| **JetBrains IDE lines differ in their embedded browser** | 2026.2 drew at 30 fps, found only by measuring | The plugin asks for its frame rate. The smoke run measures both lines before a release; see [JetBrains embedded browser](#jetbrains-embedded-browser) |

**The fisheye's triangulation.** Smyrna triangulates every node once when it
builds the hierarchy (`makeHier` in `cmd/smyrna/hier.c`), and then only the
visible nodes on each focus change. Before M6, dot-engine's `delaunayTri` slowed down
quadratically: 0.09 s for 2,000 points, 0.34 s for 4,000 and 1.8 s for 8,000.
Extrapolated, `world.gv` would have taken about 10 minutes. The fisheye now uses
Delaunator, which gives the same edges; see the [M6 checks](roadmap.md#m6-topological-fisheye).
