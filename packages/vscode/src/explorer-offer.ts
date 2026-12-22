// SPDX-License-Identifier: MIT
/** Decides when to offer the explorer. No `vscode` dependency; `extension.ts` shows the offers. */

/** A starting guess: a file this large is slow as SVG. A node count would be better, but needs a parse. */
export const LARGE_FILE_BYTES = 500_000;

/** Each method answers "offer now?". A file gets one offer per session, whatever the reason. */
export interface ExplorerOffers {
  /** `measure` returns the size in bytes. It is called only if the answer depends on it. */
  forSize(file: string, measure: () => number): boolean;
  forTimeout(file: string): boolean;
  /** The user found the explorer without an offer, so this file needs none. */
  opened(file: string): void;
}

export function createExplorerOffers(): ExplorerOffers {
  const settled = new Set<string>();
  const offerOnce = (file: string): boolean => {
    if (settled.has(file)) return false;
    settled.add(file);
    return true;
  };
  return {
    forSize: (file, measure) =>
      !settled.has(file) && measure() >= LARGE_FILE_BYTES && offerOnce(file),
    forTimeout: offerOnce,
    opened: (file) => void settled.add(file),
  };
}
