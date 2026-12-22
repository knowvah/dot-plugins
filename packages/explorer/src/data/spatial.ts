import Flatbush from 'flatbush';
import type { SceneData } from './extract.js';

/** Finds nodes, or the boxes around edges, that touch an area. Results are in no particular order. */
export interface SpatialIndex {
  search(minX: number, minY: number, maxX: number, maxY: number): number[];
}

const NODE_SIZE = 16;

/** The buffer can be transferred. Null without items, which Flatbush rejects. */
function build(count: number, addAll: (index: Flatbush) => void): ArrayBuffer | null {
  if (count === 0) return null;
  const index = new Flatbush(count, NODE_SIZE, Float32Array);
  addAll(index);
  index.finish();
  return index.data as ArrayBuffer;
}

/** Indexes x, y pairs. */
export function buildIndex(positions: Float32Array): ArrayBuffer | null {
  return build(positions.length / 2, (index) => {
    for (let i = 0; i < positions.length; i += 2) index.add(positions[i]!, positions[i + 1]!);
  });
}

export function buildEdgeIndex({ positions, edges, edgeCount }: SceneData): ArrayBuffer | null {
  return build(edgeCount, (index) => {
    for (let i = 0; i < edges.length; i += 2) {
      const [tail, head] = [edges[i]! * 2, edges[i + 1]! * 2];
      const [x1, y1, x2, y2] = [positions[tail]!, positions[tail + 1]!, positions[head]!, positions[head + 1]!];
      index.add(Math.min(x1, x2), Math.min(y1, y2), Math.max(x1, x2), Math.max(y1, y2));
    }
  });
}

export function openIndex(data: ArrayBuffer | null): SpatialIndex {
  return data ? Flatbush.from(data) : { search: () => [] };
}
