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

/** x, y for each of these nodes. */
export function pointsOf({ positions }: SceneData, nodes: ArrayLike<number>): Float32Array {
  const points = new Float32Array(nodes.length * 2);
  for (let i = 0; i < nodes.length; i++) points.set(positions.subarray(nodes[i]! * 2, nodes[i]! * 2 + 2), i * 2);
  return points;
}
