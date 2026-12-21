import type { SceneData } from './extract.js';

export type LoadStep = 'parsing' | 'preparing';

/** The page posts the file as one ArrayBuffer. The worker posts these back. */
export type WorkerReply =
  | { type: 'progress'; step: LoadStep }
  | { type: 'ready'; scene: SceneData; index: ArrayBuffer | null } // null when there are no nodes
  | { type: 'needs-layout'; nodes: number; positioned: number }
  | { type: 'error'; message: string; line?: number; column?: number };

export type FinalReply = Exclude<WorkerReply, { type: 'progress' }>;
