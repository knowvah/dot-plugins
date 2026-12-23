import type { SceneData } from '../data/extract.js';

const NUMBERS_PER_CURVE = 8;
const BYTES_PER_CURVE = NUMBERS_PER_CURVE * Float32Array.BYTES_PER_ELEMENT;

/** Binary data for a curve layer, without colors of its own: two control points, then the other two. */
export function curveData(curves: Float32Array) {
  const half = { value: curves, size: 4, stride: BYTES_PER_CURVE };
  return {
    length: curves.length / NUMBERS_PER_CURVE,
    attributes: { getStart: { ...half, offset: 0 }, getEnd: { ...half, offset: BYTES_PER_CURVE / 2 } },
  };
}

export function curvesOf({ geometry: { curves, curveStarts } }: SceneData, edge: number): Float32Array {
  return curves.subarray(curveStarts[edge]! * NUMBERS_PER_CURVE, curveStarts[edge + 1]! * NUMBERS_PER_CURVE);
}

function pairsOf(values: Float32Array, nodes: ArrayLike<number>): Float32Array {
  const pairs = new Float32Array(nodes.length * 2);
  for (let i = 0; i < nodes.length; i++) pairs.set(values.subarray(nodes[i]! * 2, nodes[i]! * 2 + 2), i * 2);
  return pairs;
}

/** Every curve, in the color of its edge. */
export function coloredCurves({ edgeCount, geometry: { curves, curveStarts, edgeLines } }: SceneData) {
  const data = curveData(curves);
  const colors = new Uint8ClampedArray(data.length * 4);
  for (let edge = 0; edge < edgeCount; edge++) {
    const color = edgeLines.subarray(edge * 4, edge * 4 + 4);
    for (let i = curveStarts[edge]!; i < curveStarts[edge + 1]!; i++) colors.set(color, i * 4);
  }
  return { ...data, attributes: { ...data.attributes, getColor: { value: colors, size: 4 } } };
}

/** Every node, in its own colors. */
export function coloredNodes({ nodeCount, positions, geometry }: SceneData) {
  const { sizes, outlines, nodeFills, nodeLines } = geometry;
  return {
    length: nodeCount,
    attributes: {
      getPosition: { value: positions, size: 2 },
      getSize: { value: sizes, size: 2 },
      getOutline: { value: Float32Array.from(outlines), size: 1 },
      getFillColor: { value: nodeFills, size: 4 },
      getLineColor: { value: nodeLines, size: 4 },
    },
  };
}

/** Chosen nodes, in the order asked, without colors of their own. */
export function someNodes({ positions, geometry: { sizes, outlines } }: SceneData, nodes: ArrayLike<number>) {
  return {
    length: nodes.length,
    attributes: {
      getPosition: { value: pairsOf(positions, nodes), size: 2 },
      getSize: { value: pairsOf(sizes, nodes), size: 2 },
      getOutline: { value: Float32Array.from(nodes, (node) => outlines[node]!), size: 1 },
    },
  };
}
