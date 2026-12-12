# M0 findings

Measured on 2026-12-12 with throwaway code. This closes
[decision 3](design.md#3-renderer).

## Recommendation

**Use deck.gl.** If it gets in the way later, we write our own WebGL2 renderer.

- All four candidates met both frame-rate targets, so speed did not decide it.
- deck.gl is the most used and most actively developed of the three libraries.
- It needed 101 lines of our code, against 171 for our own renderer.
- Its bundle is the largest, but that is not a concern next to dot-engine's size.
- Our own renderer also passed every check we ran, so the fallback is real.

**Not tested:** a Dev Container or any other remote session. VS Code was tested
only with short trial runs. Both are now [M3](roadmap.md#m3-vs-code-explorer) checks.

## How it was measured

- Every candidate drew all nodes as points and all edges as straight lines, with
  nothing hidden when zoomed out.
- Each run followed the same 10-second camera path: hold, zoom in 50 times, pan,
  zoom out. The drawing area was 1280x800.
- Pages used the content policy in [design.md](design.md#vs-code-webview).
- "First view" runs from handing over the file's bytes to the first frame showing
  the graph, so it includes parsing.
- Machine: Apple M2 Max, Chrome 159. Runs started only at a load below 4.

## Browser results

Averages of five runs per candidate and graph. Memory is the highest peak of the
five, for all of Chrome. The display runs at 60 Hz, so 60 fps is the most any
candidate could score; we read "60 fps" as 59.5 or more.

**`4elt.gv`** (targets: first view 2 s, 60 fps)

| Candidate | Average fps | Slowest 1% of frames | First view | Peak memory |
|---|---:|---:|---:|---:|
| Raw WebGL2 | 60.0 | 18.5 ms | 0.33 s | 790 MB |
| deck.gl | 60.0 | 18.7 ms | 0.38 s | 809 MB |
| cosmos.gl | 60.0 | 18.7 ms | 0.41 s | 822 MB |
| sigma | 59.9 | 21.7 ms | 0.56 s | 914 MB |

**`world.gv`** (targets: first view 8 s, 30 fps)

| Candidate | Average fps | Slowest 1% of frames | First view | Peak memory |
|---|---:|---:|---:|---:|
| Raw WebGL2 | 60.0 | 18.7 ms | 2.5 s | 1,381 MB |
| deck.gl | 60.0 | 18.7 ms | 2.5 s | 1,425 MB |
| cosmos.gl | 60.0 | 18.7 ms | 2.6 s | 1,385 MB |
| sigma | 58.9 | 53.4 ms | 3.5 s | 1,516 MB |

- Runs of the same candidate differed by less than 7%.
- There were no content policy violations.
- Parsing takes about 2.4 s of the `world.gv` first view, whichever renderer is
  used. A faster first view has to come from faster parsing.
- One run each with labels, zoomed in, gave the same frame rates.

**Speed to spare.** A 60 Hz display hides how much faster a renderer could go, so
we also ran at 120 Hz with four times the pixels. deck.gl, cosmos.gl and raw
WebGL2 held 120 fps on both graphs. sigma averaged 119.7 and 117.7. This is one
run per graph, or two for raw WebGL2; we had planned three, but other work kept the
machine too busy.

## Comparing the candidates

| | Raw WebGL2 | deck.gl | cosmos.gl | sigma |
|---|---|---|---|---|
| Lines of our code | 171 | 101 | 64 | 53 |
| Added bundle size, gzipped | 4.5 KB | 243.5 KB | 221.3 KB | 113.0 KB |
| Recovers from a lost WebGL context | Yes | Only with our fix | No | Yes |
| Has its own labels | No | Yes | No | Yes |
| Downloads in the last week | — | 1,745,000 | 155,000 | 786,000 |
| Commits in the last year | — | 899 | 584 | 433 |
| People who committed in the last year | — | 56 | 7 | 7 |

Activity figures are from npm and GitHub on 2026-12-12. The deck.gl downloads are
for `@deck.gl/core`. One person made 424 of sigma's 433 commits.

The line counts cover only drawing, the camera and simple labels. Picking was not
built for any candidate.

## VS Code results

A throwaway extension opened each file as the real one will, sent it to a webview
and ran the same camera path. **These are one or two runs each on a busy machine**
(load 4.8 to 11.7), so treat the times as a rough guide.

| | `4elt.gv` fps | `4elt.gv` first view | `world.gv` fps | `world.gv` first view | `world.gv` peak memory |
|---|---:|---:|---:|---:|---:|
| Raw WebGL2 | 60.0 | 0.4 s | 60.0 | 2.9 s | 2.7 GB |
| deck.gl | 60.0 | 0.8 s | 60.0 | 3.0 s | 2.7 GB |
| sigma | 60.0 | 1.6 s | 60.0 | 4.0 s | 2.7 GB |

- WebGL2 worked on the real GPU under the strict policy, with no violations.
- Parsing ran in a worker started from a `blob:` URL.
- `world.gv` opened without a crash. The 2.7 GB covers all of VS Code, which used
  2.0 GB with a tiny graph. We did not look for the point where it runs out.
- For `world.gv` (16.3 MB), opening the document took 0.21 to 0.22 s, reading its
  text 0.04 s, and sending it to the webview and getting a reply 0.02 to 0.03 s.

## Remote sessions

Not tested. VS Code's documentation says the extension runs in the container while
the webview runs on the local machine, so the whole file has to cross the
connection.

A local Dev Container can prove that this works and show how much is sent. It
**cannot show real network speed**, because nothing leaves the machine.

## What this means for later milestones

**M2, the viewer**

- **Rebuild after a lost context.** deck.gl reports the loss but stays blank. Our
  fix listens for `webglcontextlost` on the canvas, destroys the view and creates
  it again with new layers. It brought back an identical picture on both graphs
  and took 15 lines. `destroy()` can trigger the same event, so it must not cause a
  rebuild.
- **Edges need a second copy of the positions.** deck.gl's line layer cannot look
  up nodes by index, so each edge carries both its end points. That is 2.4 MB for
  `world.gv`.
- **Allow only one copy of luma.gl,** the WebGL library under deck.gl. With two
  copies installed, nothing was drawn. The error overlay it then showed also broke
  the content policy, so a shader error can look like a policy problem.
- **Keep deck.gl behind a small interface.** The spike used four calls: mount, set
  the view, turn labels on or off, and destroy. That is what keeps a switch to our
  own renderer cheap.

**M3, VS Code**

- Run the timed benchmark in VS Code and one remote session. Neither was finished
  here.

**When to switch to our own renderer**

- deck.gl's layers make labels, picking or the fisheye's changing buffers harder
  than writing them ourselves.

## Surprises

- sigma had the slowest frames in Chrome, yet ran at a steady 60 fps in VS Code. We
  did not look into why.
- cosmos.gl, like deck.gl, stays blank after a lost context. We did not try to fix
  it.
- Reading a WebGL canvas after its frame has been shown can return solid black.
  Image tests must read it in the same frame that drew it.

## Where the numbers come from

The spike lives in a local, unpublished repository. Its `results/` folder holds one
file per run, `summary.md`, `context-loss.txt`, `code-size.txt` and
`vscode-trial/`. The activity figures are the exception: they were read directly
from npm and GitHub.
