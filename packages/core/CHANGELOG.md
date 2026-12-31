# Changelog

## [4.10.1](https://github.com/knowvah/dot-plugins/compare/dot-core-v4.10.0...dot-core-v4.10.1) (2026-12-31)


### Bug Fixes

* **core:** embed only the drawing, without links that run a script ([ce78b2f](https://github.com/knowvah/dot-plugins/commit/ce78b2f4355799c8de6aa00f947d843b4712722c))
* **core:** embed only the drawing, without links that run a script ([1e20cc8](https://github.com/knowvah/dot-plugins/commit/1e20cc8c0e323343929e0fde7f5b226172bb3c92))
* **core:** look for link tags in linear time ([2038d9a](https://github.com/knowvah/dot-plugins/commit/2038d9aae83ac222570bfe35c4b8727ccd472c79))

## [4.10.0](https://github.com/knowvah/dot-plugins/compare/dot-core-v4.9.0...dot-core-v4.10.0) (2026-12-28)


### Features

* support the nop, nop1 and nop2 engines ([ee048e8](https://github.com/knowvah/dot-plugins/commit/ee048e896031d057f7bd5ca5b3d964b09363e2c1))
* support the nop, nop1 and nop2 engines ([503d2d0](https://github.com/knowvah/dot-plugins/commit/503d2d093ea751e2d60bbb1a34d49da5097543d5))

## [4.9.0](https://github.com/knowvah/dot-plugins/compare/dot-core-v4.8.0...dot-core-v4.9.0) (2026-12-28)


### Miscellaneous Chores

* **dot-core:** Synchronize npm packages versions

## [4.8.0](https://github.com/knowvah/dot-plugins/compare/dot-core-v4.7.0...dot-core-v4.8.0) (2026-12-24)


### Miscellaneous Chores

* **dot-core:** Synchronize npm packages versions

## [4.7.0](https://github.com/knowvah/dot-plugins/compare/dot-core-v4.6.0...dot-core-v4.7.0) (2026-12-23)


### Features

* **explorer:** focus on a node and merge what is far from it ([6f76bf8](https://github.com/knowvah/dot-plugins/commit/6f76bf8747dfe0e7251302c3d688bfd70116a89d))

## [4.6.0](https://github.com/knowvah/dot-plugins/compare/dot-core-v4.5.0...dot-core-v4.6.0) (2026-12-23)


### Features

* **explorer:** draw clusters, the background and turned pages ([3ba8bf7](https://github.com/knowvah/dot-plugins/commit/3ba8bf7eff27186634d09704695423caebce2c96))
* **explorer:** require dot-engine 2.15.0 ([55470cb](https://github.com/knowvah/dot-plugins/commit/55470cbfa60576bf313fd371b015ff003bf1a216))

## [4.5.0](https://github.com/knowvah/dot-plugins/compare/dot-core-v4.4.0...dot-core-v4.5.0) (2026-12-23)


### Miscellaneous Chores

* **dot-core:** Synchronize npm packages versions

## [4.4.0](https://github.com/knowvah/dot-plugins/compare/dot-core-v4.3.0...dot-core-v4.4.0) (2026-12-23)


### Miscellaneous Chores

* **dot-core:** Synchronize npm packages versions

## [4.3.0](https://github.com/knowvah/dot-plugins/compare/dot-core-v4.2.1...dot-core-v4.3.0) (2026-12-23)


### Miscellaneous Chores

* **dot-core:** Synchronize npm packages versions

## [4.2.1](https://github.com/knowvah/dot-plugins/compare/dot-core-v4.2.0...dot-core-v4.2.1) (2026-12-22)


### Miscellaneous Chores

* **dot-core:** Synchronize npm packages versions

## [4.2.0](https://github.com/knowvah/dot-plugins/compare/dot-core-v4.1.0...dot-core-v4.2.0) (2026-12-22)


### Miscellaneous Chores

* **dot-core:** Synchronize npm packages versions

## [4.1.0](https://github.com/knowvah/dot-plugins/compare/dot-core-v4.0.0...dot-core-v4.1.0) (2026-12-21)


### Features

* dot-explorer data worker (M2, part 1) ([746c0f7](https://github.com/knowvah/dot-plugins/commit/746c0f755f5572ef65786ae1115c62ff4785f067))

## [4.0.0](https://github.com/knowvah/dot-plugins/compare/dot-core-v3.0.0...dot-core-v4.0.0) (2026-10-11)


### ⚠ BREAKING CHANGES

* **core:** requires @knowvah/dot-engine >=2.0.0 (peer range raised from >=1.2.5)
* requires @knowvah/dot-engine >=2.0.0 (peer range raised from >=1.2.5). Consumers must upgrade the engine.

### Features

* **core:** render client-side diagrams with renderSvgAsync ([4af8f43](https://github.com/knowvah/dot-plugins/commit/4af8f43d59c6184c426b2a994c4d009e6ecee2c5))
* require @knowvah/dot-engine &gt;=2.0.0 ([8aa0a3d](https://github.com/knowvah/dot-plugins/commit/8aa0a3dab7243a5ba70d354345d2248e9803c8c2))


### Bug Fixes

* **core:** ignore stale &lt;dot-diagram&gt; renders ([d59034e](https://github.com/knowvah/dot-plugins/commit/d59034ed26ea1da4e4b759dbe1b590965209900c))
* **core:** render dot-engine 2.0 usage errors as an error panel ([a190b31](https://github.com/knowvah/dot-plugins/commit/a190b31b7606ea51ac7c1e044d53207efb1fa7ba))

## [3.0.0](https://github.com/knowvah/dot-plugins/compare/dot-core-v2.0.0...dot-core-v3.0.0) (2026-09-19)


### ⚠ BREAKING CHANGES

* Node 22 and Node 24 are no longer supported. Consumers must run Node 26 or later.

### Features

* require node 26 and refresh dev dependencies ([#29](https://github.com/knowvah/dot-plugins/issues/29)) ([1e322ab](https://github.com/knowvah/dot-plugins/commit/1e322ab8d24e6d93edafb3b81a37591a690c51a1))

## [2.0.0](https://github.com/knowvah/dot-plugins/compare/dot-core-v1.0.0...dot-core-v2.0.0) (2026-08-02)


### ⚠ BREAKING CHANGES

* **deps:** markdown-it 15 is now required. Consumers pinning markdown-it 14 must upgrade.

### Features

* raise the node engines floor to 22 across published packages ([300e046](https://github.com/knowvah/dot-plugins/commit/300e04638eb72ab3202590a20d224b766b71d0dd))


### Miscellaneous Chores

* **deps:** dependency upgrade — esbuild CVE, jsdom 30, vitest 4, markdown-it 15 ([#25](https://github.com/knowvah/dot-plugins/issues/25)) ([4302a48](https://github.com/knowvah/dot-plugins/commit/4302a48b63b8f5b3afa63636a43bda1cc4281edd))

## [1.0.0](https://github.com/knowvah/dot-plugins/compare/dot-core-v0.1.0...dot-core-v1.0.0) (2026-07-24)


### Features

* declare stable 1.0 public API ([42e6d4e](https://github.com/knowvah/dot-plugins/commit/42e6d4eea7c0550ea2c3e46350064a8765712996))
* depend on @knowvah/dot-engine 1.x as render engine ([564a6a7](https://github.com/knowvah/dot-plugins/commit/564a6a7f28f150d772fb5fe3c70e39fc603407aa))
