import type { DataClient } from '../data/client.js';
import type { SceneData } from '../data/extract.js';
import { type Size, type View, visibleBounds } from '../logic/camera.js';
import { edgeSteps, nodeSteps } from '../logic/default-steps.js';
import { drawOrder, edgeId } from '../logic/draw-order.js';
import type { PickSource } from '../logic/pick.js';
import { type Drawing, type DrawStep, parseXdot } from '../logic/xdot.js';

/** With more items than this in view, only the graphics card draws the graph. */
export const MAX_EXACT = 4_000;
/** Steps are also fetched this many pixels around the view, so that moving seldom has to wait. */
const AHEAD = 400;
/** Characters of steps to keep. Those just asked for stay in any case. */
export const MAX_KEPT = 8_000_000;

export interface ExactParts {
  source: PickSource;
  client: Pick<DataClient, 'drawings'>;
  /** More steps have arrived. */
  onArrived(): void;
}

/** Remembers the steps of items, and forgets the oldest once there are too many. */
function createStore() {
  const kept = new Map<number, { lists: DrawStep[][]; characters: number }>();
  let characters = 0;
  return {
    has: (id: number) => kept.has(id),
    get: (id: number) => kept.get(id)!.lists,
    add(id: number, texts: readonly string[]): void {
      const size = texts.reduce((sum, text) => sum + text.length, 0);
      kept.set(id, { lists: texts.map(parseXdot), characters: size });
      characters += size;
    },
    trim(needed: ReadonlySet<number>): void {
      for (const [id, { characters: size }] of kept) {
        if (characters <= MAX_KEPT) return;
        if (needed.has(id)) continue;
        kept.delete(id);
        characters -= size;
      }
    },
  };
}

/** The drawing steps of items, by their number in `draw-order.ts`. */
export type Steps = ReturnType<typeof createFetcher>;

/** For a file with drawing steps. The worker has them as text. */
function createFetcher({ nodeCount }: SceneData, client: ExactParts['client'], onArrived: () => void) {
  const store = createStore();
  let isAsking = false;
  return {
    has: store.has,
    get: store.get,
    /** Does nothing while waiting for an earlier answer. The next frame asks again. */
    async fetch(ids: readonly number[]): Promise<void> {
      const missing = ids.filter((id) => !store.has(id));
      if (isAsking || missing.length === 0) return;
      isAsking = true;
      const nodes = missing.filter((id) => id < nodeCount);
      const edges = missing.filter((id) => id >= nodeCount);
      const answer = await client.drawings({ nodes: Uint32Array.from(nodes), edges: Uint32Array.from(edges, (id) => id - nodeCount) });
      isAsking = false;
      // The file has been closed.
      if (!answer) return;
      nodes.forEach((id, i) => store.add(id, answer.nodes[i]!));
      edges.forEach((id, i) => store.add(id, answer.edges[i]!));
      store.trim(new Set(ids));
      onArrived();
    },
  };
}

/** For a file without any. They are cheap to make up, so they are not kept. */
const createMaker = (scene: SceneData): Steps => ({
  has: () => true,
  get: (id) => [id < scene.nodeCount ? nodeSteps(scene, id) : edgeSteps(scene, id - scene.nodeCount)],
  fetch: async () => {},
});

export type Exact = ReturnType<typeof createExact>;

/** Finds what to draw exactly. */
export function createExact({ source: { scene, nodes, edges }, client, onArrived }: ExactParts) {
  const steps = scene.geometry.hasSteps ? createFetcher(scene, client, onArrived) : createMaker(scene);
  const order = drawOrder(scene);
  /** Undefined if there are too many. */
  const itemsIn = (view: View, size: Size, margin: number): number[] | undefined => {
    const { minX, minY, maxX, maxY } = visibleBounds(view, size, margin);
    const found = nodes.search(minX, minY, maxX, maxY);
    if (found.length > MAX_EXACT) return undefined;
    for (const edge of edges.search(minX, minY, maxX, maxY)) found.push(edgeId(scene, edge));
    return found.length > MAX_EXACT ? undefined : found;
  };
  return {
    steps,
    /** Undefined if there is too much to draw, or if steps are still on their way. */
    drawingOf(view: View, size: Size): Drawing | undefined {
      const ids = itemsIn(view, size, 0);
      if (!ids) return undefined;
      void steps.fetch(itemsIn(view, size, AHEAD) ?? ids);
      if (!ids.every(steps.has)) return undefined;
      return ids.sort((a, b) => order[a]! - order[b]!).flatMap(steps.get);
    },
    /** Fetches what a view needs, so that its first frame can be exact. */
    prepare: (view: View, size: Size): Promise<void> => steps.fetch(itemsIn(view, size, 0) ?? []),
  };
}
