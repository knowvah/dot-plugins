# Remote check for M3

Run by hand on 2026-12-22 with `pnpm --filter dot-vscode bench:remote`. The extension
ran in a local Dev Container, and the explorer's page on the Mac.

**This is not the speed of a real network.** Nothing left the machine. It shows that
remote sessions work, and that the whole file is sent.

VS Code 1.151.1, extension on Linux (`node:22`), Apple M2 Max, load 2.53. One run each.

| Graph | File sent (MB) | Sending (ms) | First view (ms) | Average fps |
|---|---:|---:|---:|---:|
| 4elt | 1.3 | 57 | 671 | 60.0 |
| world | 16.3 | 164 | 3145 | 60.0 |

On a real network, add the time to send the file. At 50 Mbit/s, for example,
`world.gv` would take about 2.6 s, if nothing is compressed on the way.
