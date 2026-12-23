export interface ExplorerOptions {
  /** The host supplies workers, because each host has its own loading rules. */
  createWorker(kind: 'data'): Worker;
  /**
   * For an explorer inside a page that scrolls: the wheel and touch move the page until the reader clicks or
   * tabs into the explorer, and again after they leave it. Default `false`: they always move the graph.
   */
  clickToActivate?: boolean;
  /** A failure after `open` has returned, such as a WebGL context that cannot be rebuilt. */
  onError?(error: Error): void;
}

export interface Explorer {
  /** Takes ownership of `source`: the buffer is transferred to a worker. */
  open(source: ArrayBuffer, options?: OpenOptions): Promise<OpenResult>;
  /** Stops an open in progress, which then resolves `cancelled`. */
  cancel(): void;
  dispose(): void;
}

export interface OpenOptions {
  /**
   * Called once if any node has no position. Resolves with the same graph as DOT text with positions; the viewer
   * shows the time and a Cancel button meanwhile. A rejection's message is shown. Stop the work when `signal`
   * aborts. Without this, such a file opens as `needs-layout`.
   */
  layout?(signal: AbortSignal): Promise<ArrayBuffer>;
}

export type OpenResult =
  | { status: 'ready'; nodes: number; edges: number }
  | { status: 'needs-layout'; nodes: number; positioned: number }
  | { status: 'cancelled' }
  | { status: 'error'; message: string; line?: number; column?: number };
