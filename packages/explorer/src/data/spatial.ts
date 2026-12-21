import Flatbush from 'flatbush';

/** Finds nodes by position. Results are node indices in no particular order. */
export interface NodeIndex {
  search(minX: number, minY: number, maxX: number, maxY: number): number[];
}

const NODE_SIZE = 16;

/** Indexes x, y pairs. The buffer can be transferred. Null without points, which Flatbush rejects. */
export function buildIndex(positions: Float32Array): ArrayBuffer | null {
  const count = positions.length / 2;
  if (count === 0) return null;
  const index = new Flatbush(count, NODE_SIZE, Float32Array);
  for (let i = 0; i < positions.length; i += 2) index.add(positions[i]!, positions[i + 1]!);
  index.finish();
  return index.data as ArrayBuffer;
}

export function openIndex(data: ArrayBuffer | null): NodeIndex {
  return data ? Flatbush.from(data) : { search: () => [] };
}
