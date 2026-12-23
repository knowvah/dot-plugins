// SPDX-License-Identifier: MIT
/** Messages between the extension and the explorer's webview. Types only, so both sides can import it. */

import type { ControlsCorner } from '@knowvah/dot-explorer';

export type ToWebview =
  /** Show this file. Replaces the one being shown or parsed. The corner counts only for the page's first file. */
  | { type: 'open'; bytes: ArrayBuffer; controlsCorner?: ControlsCorner | undefined }
  /** The document no longer matches what is shown. */
  | { type: 'changed' }
  /** The file with positions, for the `lay-out` with this number. */
  | { type: 'laid-out'; layout: number; bytes: ArrayBuffer }
  /** `message` is for the user. */
  | { type: 'layout-failed'; layout: number; message: string };

/** What the extension may log about an open. An error's message stays out, because it may quote the file. */
export type OpenSummary =
  | { status: 'ready'; nodes: number; edges: number }
  | { status: 'needs-layout'; nodes: number; positioned: number }
  | { status: 'cancelled' }
  | { status: 'error'; line?: number; column?: number };

export type FromWebview =
  /** The page is listening. */
  | { type: 'ready' }
  /** The user asked for the current text. */
  | { type: 'reload' }
  /** The file has arrived, and parsing starts. Shows how long sending took, which matters in remote sessions. */
  | { type: 'received'; byteLength: number }
  /** The file last sent has nodes without positions. The page numbers its layouts. */
  | { type: 'lay-out'; layout: number }
  | { type: 'cancel-layout'; layout: number }
  | { type: 'result'; result: OpenSummary }
  /** The user put the on-screen controls somewhere else. */
  | { type: 'controls-moved'; corner: ControlsCorner }
  /** A failure after opening, such as a lost WebGL context, or one in the page itself. */
  | { type: 'failed'; message: string }
  /** The page's own content policy blocked something. */
  | { type: 'violation'; directive: string; blocked: string };
