import type { SceneData } from '../data/extract.js';
import type { SpatialIndex } from '../data/spatial.js';
import { arrowsFor } from '../logic/arrows.js';
import { fitView, panBy, type Size, zoomAt, zoomRange } from '../logic/camera.js';
import { createLabelPlacer } from '../logic/labels.js';
import { createTextMeasurer } from '../render/label-canvas.js';
import type { Renderer } from '../render/renderer.js';
import { attachInput } from './input.js';

export interface SceneView {
  /** Settles when the graph is first drawn, or cannot be. */
  readonly ready: Promise<void>;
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

/** Shows one graph and lets the user look around it. */
export function showScene(stage: HTMLElement, renderer: Renderer, scene: SceneData, index: SpatialIndex): SceneView {
  const placeLabels = createLabelPlacer({ scene, index, measure: createTextMeasurer() });
  let size = sizeOf(stage);
  let fitted = fitView(scene.positions, size);
  let view = fitted;
  const frame = createFrame(() => {
    renderer.setView(view);
    renderer.setArrows(arrowsFor(scene, view, size));
    renderer.setLabels(placeLabels(view, size));
  });
  const moveTo = (next: typeof view) => {
    view = next;
    frame.request();
  };
  const onResize = () => {
    const wasFitted = view === fitted;
    size = sizeOf(stage);
    fitted = fitView(scene.positions, size);
    moveTo(wasFitted ? fitted : view);
  };

  let stop = () => {};
  const start = () => {
    const detach = attachInput(stage, {
      pan: (dx, dy) => moveTo(panBy(view, dx, dy)),
      zoom: (cursor, factor) => moveTo(zoomAt(view, size, { cursor, factor, range: zoomRange(fitted) })),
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
    destroy() {
      destroyed = true;
      stop();
      frame.cancel();
      renderer.destroy();
    },
  };
}
