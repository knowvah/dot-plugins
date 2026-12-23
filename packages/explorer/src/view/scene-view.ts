import { arrowsFor } from '../logic/arrows.js';
import { centreOn, fitView, panBy, type Point, type Size, zoomAt, zoomRange } from '../logic/camera.js';
import { createLabelPlacer } from '../logic/labels.js';
import { type Marks, NO_MARKS, rankNodes } from '../logic/marks.js';
import { type Item, pick, type PickSource } from '../logic/pick.js';
import { createTextMeasurer } from '../render/label-canvas.js';
import type { Renderer } from '../render/renderer.js';
import { attachInput } from './input.js';

export interface SceneView {
  /** Settles when the graph is first drawn, or cannot be. */
  readonly ready: Promise<void>;
  setMarks(marks: Marks): void;
  /** Moves a node to the middle, zoomed in enough to read labels. Returns where it now is on the stage. */
  centre(node: number): Point;
  /** Moves the graph by this many pixels. */
  pan(dx: number, dy: number): void;
  destroy(): void;
}

const sizeOf = (element: HTMLElement): Size => ({ width: element.clientWidth, height: element.clientHeight });

/** Draws at most once per frame, however often it is asked. */
function createFrame(draw: () => void) {
  let pending: number | undefined;
  return {
    request() {
      pending ??= requestAnimationFrame(() => {
        pending = undefined;
        draw();
      });
    },
    cancel() {
      if (pending !== undefined) cancelAnimationFrame(pending);
      pending = undefined;
    },
  };
}

export interface SceneParts {
  stage: HTMLElement;
  renderer: Renderer;
  source: PickSource;
  /** The user clicked an item, or empty space, at this point of the stage. */
  onPick(item: Item | undefined, point: Point): void;
}

/** Shows one graph and lets the user look around it. */
export function showScene({ stage, renderer, source, onPick }: SceneParts): SceneView {
  const { scene } = source;
  const placeLabels = createLabelPlacer({ scene, index: source.nodes, measure: createTextMeasurer() });
  let size = sizeOf(stage);
  const { bounds, frame: { unit } } = scene.geometry;
  let fitted = fitView(bounds, unit, size);
  let view = fitted;
  let ranks = rankNodes(scene, NO_MARKS);
  const frame = createFrame(() => {
    renderer.setView(view);
    renderer.setArrows(arrowsFor(scene, view, size));
    renderer.setLabels(placeLabels(view, size, ranks));
  });
  const moveTo = (next: typeof view) => {
    view = next;
    frame.request();
  };
  const onResize = () => {
    const wasFitted = view === fitted;
    size = sizeOf(stage);
    fitted = fitView(bounds, unit, size);
    moveTo(wasFitted ? fitted : view);
  };

  let stop = () => {};
  const start = () => {
    const detach = attachInput(stage, {
      pan: (dx, dy) => moveTo(panBy(view, dx, dy)),
      zoom: (cursor, factor) => moveTo(zoomAt(view, size, { cursor, factor, range: zoomRange(fitted) })),
      click: (point) => onPick(pick(source, view, size, point), point),
      fit: () => moveTo(fitted),
    });
    const observer = new ResizeObserver(onResize);
    observer.observe(stage);
    stop = () => {
      detach();
      observer.disconnect();
    };
    frame.request();
  };
  let destroyed = false;
  return {
    ready: renderer.mount(stage, scene, view).then(() => {
      if (!destroyed) start();
    }),
    centre(node) {
      const point = { x: scene.positions[node * 2]!, y: scene.positions[node * 2 + 1]! };
      moveTo(centreOn(view, point, 1 / unit, zoomRange(fitted)));
      return { x: size.width / 2, y: size.height / 2 };
    },
    pan: (dx, dy) => moveTo(panBy(view, dx, dy)),
    setMarks(marks) {
      ranks = rankNodes(scene, marks);
      renderer.setMarks(marks);
      frame.request();
    },
    destroy() {
      destroyed = true;
      stop();
      frame.cancel();
      renderer.destroy();
    },
  };
}
