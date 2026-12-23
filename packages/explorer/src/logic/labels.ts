import type { SceneData } from '../data/extract.js';
import type { SpatialIndex } from '../data/spatial.js';
import { type Point, type Size, toScreen, type View, visibleBounds } from './camera.js';
import { RANK } from './marks.js';
import { LABEL_HEIGHT, MIN_NODE_RADIUS, SELECTED_GAP, SELECTED_RADIUS } from './sizes.js';

/** Pixels, y down. x is the left edge of the text and y its middle. */
export interface PlacedLabel {
  text: string;
  x: number;
  y: number;
}

/** With more nodes than this on screen, labels could not be read, so only nodes that stand out get one. */
export const MAX_NODES_LABELLED = 1_000;
const GAP = 3;
/** Labels are checked only against others in the same cells, so the work does not grow with every pair. */
const CELL_WIDTH = 64;

interface Box {
  left: number;
  right: number;
  top: number;
}

const overlaps = (a: Box, b: Box) =>
  a.left < b.right && b.left < a.right && Math.abs(a.top - b.top) < LABEL_HEIGHT;

/** Remembers taken space. `claim` takes a box and returns true, or returns false if it would overlap. */
function createSpace({ width }: Size) {
  const cells = new Map<string, Box[]>();
  const cellsOf = (box: Box) => {
    const keys: string[] = [];
    const firstColumn = Math.floor(box.left / CELL_WIDTH);
    // A long label is followed only to the edge of the screen.
    const lastColumn = Math.max(firstColumn, Math.floor(Math.min(box.right, width) / CELL_WIDTH));
    const firstRow = Math.floor(box.top / LABEL_HEIGHT);
    for (let column = firstColumn; column <= lastColumn; column++) {
      keys.push(`${column},${firstRow}`, `${column},${firstRow + 1}`);
    }
    return keys;
  };
  return {
    claim(box: Box): boolean {
      const keys = cellsOf(box);
      if (keys.some((key) => cells.get(key)?.some((taken) => overlaps(taken, box)))) return false;
      for (const key of keys) {
        const taken = cells.get(key);
        if (taken) taken.push(box);
        else cells.set(key, [box]);
      }
      return true;
    },
  };
}

function countEdges({ nodeCount, edges }: SceneData): Uint32Array {
  const counts = new Uint32Array(nodeCount);
  for (const node of edges) counts[node]!++;
  return counts;
}

export interface LabelSource {
  scene: SceneData;
  index: SpatialIndex;
  /** Width of a text in pixels, in the font it will be drawn with. */
  measure(text: string): number;
}

/**
 * Prepares a scene once, then places labels for any view of it. `ranks` has a RANK for each node:
 * higher ranks come first, then nodes with more edges.
 */
export function createLabelPlacer({ scene, index, measure }: LabelSource) {
  const { positions, labels, geometry: { sizes } } = scene;
  const edgeCounts = countEdges(scene);
  const widths = new Map<number, number>();
  const widthOf = (node: number, text: string) => {
    const known = widths.get(node);
    if (known !== undefined) return known;
    const width = measure(text);
    widths.set(node, width);
    return width;
  };
  const labelAt = (node: number, { x, y }: Point, radius: number): PlacedLabel => ({
    text: labels.text.slice(labels.offsets[node], labels.offsets[node + 1]),
    x: x + radius + GAP,
    y,
  });

  const nodesToLabel = (visible: number[], ranks: Uint8Array): number[] => {
    if (visible.length <= MAX_NODES_LABELLED) return visible;
    const standOut = visible.filter((node) => ranks[node]! > RANK.usual);
    if (standOut.length <= MAX_NODES_LABELLED) return standOut;
    return standOut.filter((node) => ranks[node] === RANK.selected);
  };

  return (view: View, size: Size, ranks: Uint8Array): PlacedLabel[] => {
    const { minX, minY, maxX, maxY } = visibleBounds(view, size, 0);
    const nodes = nodesToLabel(index.search(minX, minY, maxX, maxY), ranks);
    nodes.sort((a, b) => ranks[b]! - ranks[a]! || edgeCounts[b]! - edgeCounts[a]! || a - b);
    const space = createSpace(size);
    const placed: PlacedLabel[] = [];
    for (const node of nodes) {
      const point = { x: positions[node * 2]!, y: positions[node * 2 + 1]! };
      const halfWidth = (sizes[node * 2]! / 2) * view.scale;
      const isSelected = ranks[node] === RANK.selected;
      // Clear of the ring around a selected node.
      const radius = isSelected ? Math.max(halfWidth + SELECTED_GAP, SELECTED_RADIUS) : Math.max(halfWidth, MIN_NODE_RADIUS);
      const label = labelAt(node, toScreen(view, size, point), radius);
      if (label.text === '') continue;
      const right = label.x + widthOf(node, label.text);
      if (space.claim({ left: label.x, right, top: label.y - LABEL_HEIGHT / 2 })) placed.push(label);
    }
    return placed;
  };
}
