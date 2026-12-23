import Flatbush from 'flatbush';
import type { SceneData } from './extract.js';

/** Finds the boxes around nodes, or around edges, that touch an area. Results are in no particular order. */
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

export function buildNodeIndex({ nodeCount, positions, geometry: { sizes } }: SceneData): ArrayBuffer | null {
  return build(nodeCount, (index) => {
    for (let i = 0; i < positions.length; i += 2) {
      const [x, y, halfWidth, halfHeight] = [positions[i]!, positions[i + 1]!, sizes[i]! / 2, sizes[i + 1]! / 2];
      index.add(x - halfWidth, y - halfHeight, x + halfWidth, y + halfHeight);
    }
  });
}

/** A curve stays within its control points. An edge that is not drawn is a point at its tail. */
export function buildEdgeIndex({ positions, edges, edgeCount, geometry: { curves, curveStarts } }: SceneData): ArrayBuffer | null {
  return build(edgeCount, (index) => {
    for (let edge = 0; edge < edgeCount; edge++) {
      const [start, end] = [curveStarts[edge]! * 8, curveStarts[edge + 1]! * 8];
      const tail = edges[edge * 2]! * 2;
      const box = { minX: Infinity, minY: Infinity, maxX: -Infinity, maxY: -Infinity };
      const include = (x: number, y: number) => {
        box.minX = Math.min(box.minX, x);
        box.minY = Math.min(box.minY, y);
        box.maxX = Math.max(box.maxX, x);
        box.maxY = Math.max(box.maxY, y);
      };
      if (start === end) include(positions[tail]!, positions[tail + 1]!);
      for (let i = start; i < end; i += 2) include(curves[i]!, curves[i + 1]!);
      index.add(box.minX, box.minY, box.maxX, box.maxY);
    }
  });
}

export function openIndex(data: ArrayBuffer | null): SpatialIndex {
  return data ? Flatbush.from(data) : { search: () => [] };
}
