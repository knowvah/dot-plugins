import type { GraphReader, NodeView } from '@knowvah/dot-engine/api';
import type { EmbeddedImages } from '../logic/image-size.js';
import { isTurned, turn } from './backdrop.js';
import { type Frame, type Geometry, readGeometry } from './geometry.js';

export interface SceneData {
  nodeCount: number;
  edgeCount: number;
  directed: boolean;
  /** x, y per node. Centred on 0, longer side scaled to 1, y up. */
  positions: Float32Array;
  /** tail, head per edge, as node indices. */
  edges: Uint32Array;
  /** Every label joined. Label i is text.slice(offsets[i], offsets[i + 1]); offsets has nodeCount + 1. */
  labels: { text: string; offsets: Uint32Array };
  geometry: Geometry;
}

export interface Extraction {
  scene: SceneData;
  /** Nodes with a usable `pos`. The others sit at the centre. */
  positioned: number;
}

/** A backslash and the character after it, so an escaped backslash is never read as part of `\N`. */
const ESCAPE = /\\(.)/gs;

/** The plain `label` with `\N` as the name, or the name if there is no label or it is HTML. */
function labelOf(node: NodeView): string {
  for (const { key, value, html } of node.attributes()) {
    if (key !== 'label') continue;
    if (html) break;
    return value.replace(ESCAPE, (escape, character) => (character === 'N' ? node.name : escape));
  }
  return node.name;
}

/** Half of the width given to a scene in which every node is at the same point. */
const LONE_POINT_SIZE = 36;

/** Half of the range on one axis, and half of its middle. Halving first keeps huge numbers finite. */
function halfExtent(raw: Float64Array, axis: 0 | 1): { size: number; middle: number } {
  let min = Infinity;
  let max = -Infinity;
  for (let i = axis; i < raw.length; i += 2) {
    const value = raw[i]!;
    if (value < min) min = value;
    if (value > max) max = value;
  }
  return min > max ? { size: 0, middle: 0 } : { size: max / 2 - min / 2, middle: min / 4 + max / 4 };
}

/** Works in 64 bits, so detail far from the origin survives the change to 32. NaN marks a missing point. */
function normalise(raw: Float64Array, turned: boolean): { positions: Float32Array; frame: Frame } {
  const extents = [halfExtent(raw, 0), halfExtent(raw, 1)] as const;
  // A point has no size to scale by, so it is shown as if the scene were an inch across.
  const size = Math.max(extents[0].size, extents[1].size) || LONE_POINT_SIZE;
  const positions = Float32Array.from(raw, (value, i) =>
    Number.isNaN(value) ? 0 : (value / 2 - extents[i % 2 === 0 ? 0 : 1].middle) / size,
  );
  return { positions, frame: { unit: 0.5 / size, left: 0 - extents[0].middle / size, bottom: 0 - extents[1].middle / size, turned } };
}

function readNodes(reader: GraphReader) {
  const turned = isTurned(reader);
  const raw = new Float64Array(reader.nodeCount * 2).fill(NaN);
  const offsets = new Uint32Array(reader.nodeCount + 1);
  const texts: string[] = [];
  let positioned = 0;
  for (const node of reader.nodes()) {
    const label = labelOf(node);
    texts.push(label);
    offsets[node.index + 1] = offsets[node.index]! + label.length;
    const position = node.position();
    if (!position) continue;
    positioned++;
    raw.set(turn(position.x, position.y, turned), node.index * 2);
  }
  return { ...normalise(raw, turned), labels: { text: texts.join(''), offsets }, positioned };
}

function readEdges(reader: GraphReader): Uint32Array {
  const edges = new Uint32Array(reader.edgeCount * 2);
  for (const { index, tail, head } of reader.edges()) {
    edges[index * 2] = tail;
    edges[index * 2 + 1] = head;
  }
  return edges;
}

/** Copies what the viewer needs into arrays that can be transferred, so the graph can be dropped. */
export function extract(reader: GraphReader, images: EmbeddedImages = new Map()): Extraction {
  const { positions, frame, labels, positioned } = readNodes(reader);
  const { nodeCount, edgeCount, directed } = reader;
  const edges = readEdges(reader);
  const labelAt = (node: number) => labels.text.slice(labels.offsets[node], labels.offsets[node + 1]);
  const geometry = { ...readGeometry(reader, { positions, edges }, frame, labelAt), images };
  return { scene: { nodeCount, edgeCount, directed, positions, edges, labels, geometry }, positioned };
}
