# Test approach

| What | How | Runs in CI |
|---|---|---|
| View logic | Unit tests, no GPU | Yes |
| Workers and data | Unit tests in Node | Yes |
| Rendering | Screenshots in headless Chromium | Yes |
| VS Code panel | Tests in a real VS Code | Yes, from M3 |
| Speed and memory | Benchmark on the reference machine | CPU-only checks |
| Fisheye | Comparison with C output | Yes, from saved results |

## Test graphs

Neither `4elt.gv` nor `world.gv` is copied into a repo: neither states its own
license, and `world.gv` lists IP addresses and host names.

- **CI uses generated graphs:** a seeded generator produces a mesh like `4elt.gv`
  and a tree like `world.gv`, at any size, with made-up attributes.
- **Local runs can use the real files,** read from a Graphviz checkout named by an
  environment variable. Without it, those tests are reported as skipped.

## Unit tests

The explorer package aims for 90% line, branch and function coverage, excluding
the thin layer that calls WebGL.

- **Camera:** screen to graph and back returns the same point; zoom keeps the point
  under the cursor fixed.
- **Picking:** results equal a slow check of every node and edge on random graphs.
- **Search:** matches at the start and end of a column; no match spans two nodes;
  empty values; non-English text.
- **Labels:** no overlaps; a selected node always gets its label.
- **Data:** files with no, some and malformed positions; repeated nodes; edges to
  nodes that were never declared.
- **Untrusted text:** names and attributes containing HTML appear exactly as
  written.

The read API's tests live in dot-engine and follow its rules. They compare
resolved defaults with the output of the C build.

## Rendering

- **Screenshots** of small generated graphs at fixed camera positions, compared
  with a small tolerance. Headless Chromium draws in software, so these check
  correctness and say nothing about speed.
- **Draw list checks:** tests assert which nodes, edges and labels are sent to the
  renderer. These fail more clearly than images.
- **Content policy:** the test page runs under the same policy as VS Code, and any
  violation fails the test.
- **Cleanup:** after repeated open and close, no workers or GPU buffers remain.
- **Lost context:** forced with the `WEBGL_lose_context` extension, then compared
  with the screenshot from before.

## Websites

- **Real builds:** webpack and VitePress build small sites with a copy of the built
  package, as npm would install it. A linked package would hide problems.
- **In a real browser:** late loading, failures, several on one page, a strict content
  policy, scrolling and swiping past, and moving to another page.

## Performance

CI machines have no GPU and vary in speed, so they cannot measure frame rate.

**In CI:** CPU-only steps such as extraction, search, picking and label placement.
Checks compare how time grows as the graph doubles, which catches accidental
quadratic code without depending on machine speed.

**On the reference machine:** one benchmark command opens both real graphs, pans
and zooms along a fixed path, and records time to first view, frame times and peak
memory. Results are committed with each milestone.

- Report the best of five runs, and the slowest 1% of frames.
- Record system load, and refuse to run when it is high. While planning, the same
  parse took 3.4 s normally and 17 s when other jobs were running.
- A result more than 20% worse than the last recorded one blocks the milestone
  until it is explained.

## VS Code

`packages/vscode/test/vscode` runs in a real VS Code, in CI, on the oldest supported
version and the latest. It covers the command, both offers, reloading, closing the
panel during a parse, and files that are too large. Any content policy violation
fails the run. Extensions cannot click inside a webview, so the tests use Chromium's
debugging port.

Before each release that changes the panel, run `bench` and `bench:remote` by hand;
see the [extension's README](../../packages/vscode/README.md#measuring-speed).

## Comparing the fisheye with C

The port follows dot-engine's rules: the C source is the specification.

1. A small C program links the original `lib/topfish` and saves each step's result
   for a set of graphs: triangulation, each hierarchy level, active nodes and final
   positions.
2. The saved results are committed to dot-engine, and the port is compared with
   them step by step. The first step that differs shows where to look.

Expected difficulties:

- **Randomness.** The C code shuffles with `rand()`, which differs between platforms, and
  calls `srand(0)` only in debug builds. The port must reproduce the sequence of the
  machine that made the saved results.
- **Precision.** The C code mixes `float` and `double`. The port must round to
  32 bits in the same places.
- **Triangulation ties.** When four points lie on one circle, two answers are
  valid. Comparisons must accept either, or the hierarchy will differ for a
  harmless reason.
- **Animation** is checked by its start, middle and end positions, not by video.
