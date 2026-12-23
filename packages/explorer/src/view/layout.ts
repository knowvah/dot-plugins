import type { SceneData } from '../data/extract.js';
import type { Dots, FocusedGraph } from '../data/focus.js';
import { buildEdgeIndex, buildNodeIndex, openIndex } from '../data/spatial.js';
import { type Point, type Size, type View, visibleBounds } from '../logic/camera.js';
import { createDotPainter, createDotScene, dotsOf, mix } from '../logic/dot-scene.js';
import { createLabelPlacer, type LabelOptions, type PlacedLabel } from '../logic/labels.js';
import type { Marks } from '../logic/marks.js';
import { type Item, pick, type PickSource } from '../logic/pick.js';
import type { Drawing } from '../logic/xdot.js';
import { createTextMeasurer } from '../render/label-canvas.js';
import { type Exact, MAX_EXACT, type Steps } from './exact.js';

/** One way to show the open graph. Items and marks are always those of the file. */
export interface Layout {
  /** What the renderer draws. */
  scene: SceneData;
  /** Undefined if there is too much to draw exactly, or if steps are still on their way. */
  drawingOf(view: View, size: Size): Drawing | undefined;
  labelsOf(view: View, size: Size, options: LabelOptions): PlacedLabel[];
  pick(view: View, size: Size, point: Point): Item | undefined;
  /** The marks to put on `scene`. */
  marksOf(marks: Marks): Marks;
}

/** The graph as in the file. */
export function createFileLayout(source: PickSource, { drawingOf }: Exact): Layout {
  return {
    scene: source.scene,
    drawingOf,
    labelsOf: createLabelPlacer({ scene: source.scene, index: source.nodes, measure: createTextMeasurer() }),
    pick: (view, size, point) => pick(source, view, size, point),
    marksOf: (marks) => marks,
  };
}

function marksOn({ dotOf }: Dots, { matches, selected }: Marks): Marks {
  const selectedDot = selected?.kind === 'node' ? { kind: 'node' as const, index: dotOf[selected.index]! } : undefined;
  return { matches: dotsOf(matches, dotOf), selected: selectedDot };
}

/** Lines first, so that dots cover them. */
function createDotDrawing(source: SceneData, dots: Dots, steps: Steps) {
  const { edgeSteps, dotSteps } = createDotPainter(source, dots);
  return (scene: SceneData, shown: readonly number[], edges: readonly number[]): Drawing | undefined => {
    const nodes = shown.filter((dot) => dots.counts[dot] === 1).map((dot) => dots.nodes[dot]!);
    void steps.fetch(nodes);
    if (!nodes.every(steps.has)) return undefined;
    return [...edges.map((edge) => edgeSteps(scene, edge)), ...shown.flatMap((dot) => dotSteps(scene, dot, steps.get))];
  };
}

/** The graph around a node, once the dots have come to rest. */
export function createDotLayout(source: SceneData, { dots, bounds }: FocusedGraph, steps: Steps): Layout {
  const scene = createDotScene(source, dots, bounds)(dots);
  const [nodes, edges] = [openIndex(buildNodeIndex(scene)), openIndex(buildEdgeIndex(scene))];
  const draw = createDotDrawing(source, dots, steps);
  // A line may stand for many edges, so only dots can be clicked.
  const dotsOnly = { scene, nodes, edges: openIndex(null) };
  return {
    scene,
    drawingOf(view, size) {
      const { minX, minY, maxX, maxY } = visibleBounds(view, size, 0);
      const shown = nodes.search(minX, minY, maxX, maxY);
      if (shown.length > MAX_EXACT) return undefined;
      const lines = edges.search(minX, minY, maxX, maxY);
      return shown.length + lines.length > MAX_EXACT ? undefined : draw(scene, shown.sort((a, b) => a - b), lines);
    },
    labelsOf: createLabelPlacer({ scene, index: nodes, measure: createTextMeasurer() }),
    pick(view, size, point) {
      const dot = pick(dotsOnly, view, size, point);
      return dot && { kind: 'node', index: dots.nodes[dot.index]! };
    },
    marksOf: (marks) => marksOn(dots, marks),
  };
}

const upTo = (count: number) => Array.from({ length: count }, (_, i) => i);

/** The same on its way there, with `part` from 0 to 1. Clicks mean what they will mean at the end, and there is no text beside nodes. */
export function createMovingLayouts(source: SceneData, { moving, bounds }: FocusedGraph, steps: Steps, after: Layout): (part: number) => Layout {
  const { positions, ends, sizes, endSizes, counts, edges } = moving;
  const sceneAt = createDotScene(source, moving, bounds);
  const draw = createDotDrawing(source, moving, steps);
  const [allDots, allEdges] = [upTo(counts.length), upTo(edges.length / 2)];
  const isExact = counts.length + edges.length / 2 <= MAX_EXACT;
  return (part) => {
    const scene = sceneAt({ positions: mix(positions, ends, part), sizes: mix(sizes, endSizes, part) });
    return {
      scene,
      drawingOf: () => (isExact ? draw(scene, allDots, allEdges) : undefined),
      labelsOf: () => [],
      pick: after.pick,
      marksOf: (marks) => marksOn(moving, marks),
    };
  };
}
