import type { Drive } from './drive.ts';

/** Moves all the time, because the viewer draws only when something changes. */
export const STEPS: Drive['steps'] = [
  { end: 0.1, pan: 300, zoom: 1 },
  { end: 0.2, pan: 0, zoom: 1 },
  { end: 0.5, pan: 0, zoom: 50 },
  { end: 0.8, pan: 2_560, zoom: 50 },
  { end: 1, pan: 2_560, zoom: 1 },
];
/** The last matches every node, because every node has a position. */
export const SEARCHES = ['1', 'e', 'HOST=verizon', 'pos='];
export const CLICKS = 30;
/** How long the path takes. The benchmark in packages/vscode uses it too. */
export const PATH_MS = 10_000;
