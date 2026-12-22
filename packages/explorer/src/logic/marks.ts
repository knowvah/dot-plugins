import type { SceneData } from '../data/extract.js';
import type { Item } from './pick.js';

/** What stands out from the rest of the graph. */
export interface Marks {
  /** Nodes that match the search. */
  matches: Uint32Array;
  selected?: Item | undefined;
}
export const NO_MARKS: Marks = { matches: new Uint32Array() };

/** How much a node stands out. Labels are placed in this order, highest first. */
export const RANK = { usual: 0, match: 1, selected: 2 } as const;

/** The selected node, or both ends of the selected edge. */
export function selectedNodes({ edges }: SceneData, { selected }: Marks): number[] {
  if (!selected) return [];
  const { kind, index } = selected;
  return kind === 'node' ? [index] : [edges[index * 2]!, edges[index * 2 + 1]!];
}

export function rankNodes(scene: SceneData, marks: Marks): Uint8Array {
  const ranks = new Uint8Array(scene.nodeCount);
  for (const node of marks.matches) ranks[node] = RANK.match;
  for (const node of selectedNodes(scene, marks)) ranks[node] = RANK.selected;
  return ranks;
}
