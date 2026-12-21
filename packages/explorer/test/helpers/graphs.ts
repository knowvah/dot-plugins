import { join } from 'node:path';

export const GRAPHS_DIR_VARIABLE = 'DOT_EXPLORER_GRAPHS_DIR';

/** The published counts, so a wrong or cut-off file is noticed. */
export const REAL_GRAPHS = [
  { name: '4elt', nodes: 15_606, edges: 45_878 },
  { name: 'world', nodes: 148_201, edges: 148_200 },
] as const;
export type RealGraph = (typeof REAL_GRAPHS)[number]['name'];

/**
 * Where a real test graph is, or null if the variable is not set. Read only: never copy
 * these files into the repo, because world.gv holds IP addresses and host names.
 */
export function realGraphPath(name: RealGraph, env: NodeJS.ProcessEnv = process.env): string | null {
  const directory = env[GRAPHS_DIR_VARIABLE];
  return directory ? join(directory, `${name}.gv`) : null;
}
