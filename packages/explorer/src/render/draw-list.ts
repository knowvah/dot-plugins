import type { SceneData } from '../data/extract.js';

/** Tail x, y then head x, y for each edge: deck.gl's line layer cannot look nodes up by index. */
export function edgeEndPoints({ edges, positions }: SceneData): Float32Array {
  const ends = new Float32Array(edges.length * 2);
  edges.forEach((node, i) => {
    ends[i * 2] = positions[node * 2]!;
    ends[i * 2 + 1] = positions[node * 2 + 1]!;
  });
  return ends;
}
