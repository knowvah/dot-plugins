// SPDX-License-Identifier: MIT
/** The layout process's pure core: one graph in, the same graph with positions out. */
import { agseterrf, encodeBytes, isGvError, parse } from '@knowvah/dot-engine';
import { render } from '@knowvah/dot-engine/render';

export interface LayoutRequest {
  /** The graph as DOT text, in UTF-8. */
  source: Uint8Array;
  engine: string;
}

export type LayoutReply =
  | { source: Uint8Array }
  /** For the user only: it may quote the graph. */
  | { error: string };

function describe(error: unknown): string {
  if (!isGvError(error)) return error instanceof Error ? error.message : String(error);
  const { friendlyMessage, message, location } = error;
  const text = friendlyMessage || message;
  return location ? `Line ${location.line}, column ${location.column}: ${text}` : text;
}

export function layOut({ source, engine }: LayoutRequest): LayoutReply {
  // The engine also prints its messages, which may quote the graph.
  const previous = agseterrf(() => {});
  try {
    return { source: encodeBytes(render(parse(source), 'dot', { engine })) };
  } catch (error) {
    return { error: describe(error) };
  } finally {
    agseterrf(previous);
  }
}
