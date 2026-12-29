// SPDX-License-Identifier: MIT
/**
 * The layout worker's pure core: one graph in, the same graph with positions and drawing steps out. The same as
 * `packages/vscode/src/layout-request.ts`, which runs in a process of the extension host.
 */
// All from one entry point: `/render` is a second copy of the engine, which fails on a graph parsed by this one.
import { engineErrorText } from '@knowvah/dot-core';
import { agseterrf, encodeBytes, isGvError, parse, render } from '@knowvah/dot-engine';

export interface LayoutRequest {
  /** The graph as DOT text, in UTF-8. */
  source: Uint8Array;
  engine: string;
}

export type LayoutReply =
  /** `xdot`: DOT text with a place and the exact drawing for every node and edge. */
  | { source: Uint8Array }
  /** For the user only: it may quote the graph. */
  | { error: string };

function describe(error: unknown): string {
  if (!isGvError(error)) return error instanceof Error ? error.message : String(error);
  const { location } = error;
  const text = engineErrorText(error);
  return location ? `Line ${location.line}, column ${location.column}: ${text}` : text;
}

export function layOut({ source, engine }: LayoutRequest): LayoutReply {
  // The engine also prints its messages, which may quote the graph.
  const previous = agseterrf(() => {});
  try {
    return { source: encodeBytes(render(parse(source), 'xdot', { engine })) };
  } catch (error) {
    return { error: describe(error) };
  } finally {
    agseterrf(previous);
  }
}
