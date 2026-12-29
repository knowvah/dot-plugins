// SPDX-License-Identifier: MIT
/**
 * Messages between Kotlin and the pages. Types only, so every page can import it. The contract is
 * `plans/dot-jetbrains/protocol.md`; the Kotlin side builds and reads the same JSON.
 *
 * Text and bytes never travel in a message: a page fetches them from its own origin.
 */

import type { ControlsCorner } from '@knowvah/dot-explorer';

/** The IDE's colours, as CSS values. */
export interface ThemeColors {
  foreground: string;
  background: string;
  error: string;
  errorBackground: string;
  errorBorder: string;
  fontFamily: string;
}

export type ToPreview =
  /** Fetch `/source?id=<id>` and draw it. Ends an older render. */
  | { type: 'render'; id: number; engine: string; useCurrentColor: boolean; timeoutMs: number }
  | { type: 'theme'; colors: ThemeColors };

export type FromPreview =
  /** The page is listening. */
  | { type: 'ready' }
  /** Render `id` is on screen. `timedOut` leads to the explorer offer. */
  | { type: 'rendered'; id: number; ok: boolean; timedOut: boolean };

export type ToExplorer =
  /**
   * Fetch `/file?v=<version>` and show it. `engine` is used if a layout is needed. With `layoutProblem`, a request
   * for a layout fails at once with that text. The corner counts only for the page's first file.
   */
  | { type: 'open'; version: number; engine: string; controlsCorner?: ControlsCorner | undefined; layoutProblem?: string | undefined }
  /** The document no longer matches what is shown. */
  | { type: 'changed' }
  /** For the bar. The viewer itself always draws on white. */
  | { type: 'theme'; colors: ThemeColors };

/** What Kotlin may log about an open. An error's message stays out, because it may quote the file. */
export type OpenSummary =
  | { status: 'ready'; nodes: number; edges: number }
  | { status: 'needs-layout'; nodes: number; positioned: number }
  | { status: 'cancelled' }
  | { status: 'error'; line?: number; column?: number };

export type LayoutState = 'started' | 'done' | 'failed' | 'cancelled';

/** Why a layout failed. Out of memory is not here: the page's process ends, and Kotlin sees that. */
export type LayoutProblem = 'out of time' | 'stopped unexpectedly' | 'failed';

export type FromExplorer =
  /** The page is listening. Comes again if the page is loaded again. */
  | { type: 'ready' }
  /** The user pressed Reload. */
  | { type: 'reload' }
  /** The bytes arrived, and parsing starts. */
  | { type: 'received'; byteLength: number }
  | { type: 'result'; result: OpenSummary }
  | { type: 'layout'; state: LayoutState; engine: string; ms?: number; problem?: LayoutProblem }
  /** The user put the on-screen controls somewhere else. */
  | { type: 'controls-moved'; corner: ControlsCorner }
  /** A failure after opening, such as a lost WebGL context. */
  | { type: 'failed'; message: string }
  /** The page's own content policy blocked something. */
  | { type: 'violation'; directive: string; blocked: string };
