# Decisions

All were taken without the maintainer (`--unattended`). Each can be undone by a later commit.

## Auto-confirmed (unattended)

### D1 Plan only what #102 left open

**Decision.** Tests in every plugin, and no change to shipped code. Each other box of #94 was checked against the code:

| Item of #94 | State | Where |
|---|---|---|
| dot-engine moved to a release with the engines | done | `^2.21.3` in every package |
| Engines in the VitePress, React and VS Code READMEs, with the `pos` note | done | `packages/{vitepress,react,vscode}/README.md`; also `core` |
| `BUILTIN_ENGINES` and `dot.preview.defaultEngine` | done | `packages/vscode/src/preview.ts:20`, `package.json` |
| `ENGINE_DIRECTIVE` reads the digit | done, tested | `packages/vscode/src/preview.ts:37`, `preview.test.ts` |
| Clear "no position" error, in the preview and the explorer | done, tested | `engineErrorText` in `packages/core/src/shared.ts`; `render-request.test.ts`, `layout-request.test.ts` |
| Own positioned graphs for the engines in `layout-request.test.ts` | done | same file |
| One `nop2` diagram in build and client mode, every package | **open** | only in `packages/core` |
| Recheck the other attributes | done while planning | below |

**Turned down:** parking the issue as finished. One of its boxes is not done, and that can be done without a person.

### D2 No `nop` or `yInvert` option

**Decision.** Leave both out, as the issue suggests, until someone asks. The engines cover `-n` and `-n2`.
**Turned down:** offering them now. That is a new public option in every package, with nobody asking for it.

### D3 Peer ranges stay `>=2.0.0`

**Decision.** Keep them. An older dot-engine reports an unknown engine in the error panel, and the READMEs of `core`, VitePress and React name 2.20.
**Turned down:** `>=2.20.0`. It breaks installs of people who do not use these engines.

### D4 dot-engine stays at `^2.21.3`

**Decision.** No bump, although 2.24.2 is out. 2.21.3 has everything #94 asks for.
**Turned down:** moving to 2.24.2. The generated language table and the timings in the explorer's design document
belong to a given version, so that is work of its own.

### D5 Each test file holds the graph itself

**Decision.** Two constants, `POSITIONED_DOT` and `KEPT_ROUTE`, in each test file, as in `packages/core/src/core.test.ts`.
**Turned down:** one shared helper file. Tried: `tsc` fails with TS6059 in the published packages, because their
`rootDir` is `src` and the helper is in another package.

### D6 Browser components are tested with the real engine, in new files

**Decision.** `client.render.test.ts` (VitePress) and `index.render.test.tsx` (React), in jsdom.
**Turned down:** adding to the `*.race.test.*` files. They replace `renderDiagram` with a stand-in for the whole file.

### D7 The JetBrains plugin is included

**Decision.** It gets the same preview tests as VS Code. It did not exist when #94 was written, but both editors must
behave the same, and its preview has no test for these engines.

## Operational readiness

Tests only. Nothing new to observe, no load, no change to an API or a data format. Rollback: reversible, by reverting.

## Attributes checked

With dot-engine 2.21.3, on small graphs. "Accepted" means that it draws without an error; the drawings were not
compared with Graphviz's.

| Attribute | Result |
|---|---|
| `overlap=voronoi` (neato, fdp) | accepted |
| fdp `overlap`: `scale`, `scalexy`, `compress`, `vpsc`, `ortho`, `orthoxy`, `ortho_yx`, `portho`, `ipsep`, `prism`, `9:prism` | accepted |
| fdp `splines=compound`, with a cluster | accepted |
| sfdp `quadtree`: `normal`, `fast`, `none`, `2` | accepted |
| sfdp `rotation=30` | accepted |
| sfdp `label_scheme` 0 to 4 | accepted; 1 and 3 still stop with `UNSUPPORTED_FEATURE` when `overlap=prism` |
| neato `start=self` | accepted |
| `labelaligned=true` | works: the drawing changes |
| `xdotversion` | an input value is kept in xdot output |
| `center` | still ignored: it only matters for output on pages, which dot-engine does not have |

The language table (`packages/language/data/dot-table.json`) says the same for `center`, `label_scheme` and
`labelaligned`, so the editors already tell their users.
