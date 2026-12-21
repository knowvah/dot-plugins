export interface ExplorerOptions {
  /** The host supplies workers, because each host has its own loading rules. */
  createWorker(kind: 'data'): Worker;
  /** A failure after `open` has returned, such as a WebGL context that cannot be rebuilt. */
  onError?(error: Error): void;
}

export interface Explorer {
  /** Takes ownership of `source`: the buffer is transferred to a worker. */
  open(source: ArrayBuffer): Promise<OpenResult>;
  /** Stops an open in progress, which then resolves `cancelled`. */
  cancel(): void;
  dispose(): void;
}

export type OpenResult =
  | { status: 'ready'; nodes: number; edges: number }
  | { status: 'needs-layout'; nodes: number; positioned: number }
  | { status: 'cancelled' }
  | { status: 'error'; message: string; line?: number; column?: number };
