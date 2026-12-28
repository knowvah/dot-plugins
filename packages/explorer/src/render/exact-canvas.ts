import type { Geometry } from '../data/geometry.js';
import { createBackdrop } from '../logic/backdrop.js';
import type { View } from '../logic/camera.js';
import type { Drawing } from '../logic/xdot.js';
import { matchSize } from './canvas-size.js';
import { createImageStore } from './image-store.js';
import { paintSteps } from './step-painter.js';
import { fillParent } from './style.js';

/** The names in all image steps. */
const imagesIn = (drawing: Drawing) =>
  new Set(drawing.flatMap((steps) => steps.flatMap((step) => (step.op === 'image' ? [step.name] : []))));

export interface ExactCanvas {
  /** Without a drawing it shows only the page and its clusters. */
  draw(view: View, drawing: Drawing | undefined): void;
  setBackdrop(backdrop: Geometry['backdrop']): void;
  destroy(): void;
}

/** A 2D canvas with the drawing from the file. Text is only ever drawn, so it cannot become HTML. */
export function createExactCanvas(container: HTMLElement, geometry: Pick<Geometry, 'frame' | 'backdrop' | 'images'>): ExactCanvas {
  const { unit, left, bottom, turned } = geometry.frame;
  let backdropIn = createBackdrop(geometry.backdrop);
  const canvas = document.createElement('canvas');
  // For tests: this is not the canvas of the graphics card.
  canvas.dataset['layer'] = 'exact';
  fillParent(canvas);
  container.append(canvas);
  const context = canvas.getContext('2d')!;
  let isEmpty = true;
  /** Draws the same again. */
  let redraw = () => {};
  let pending: number | undefined;
  /** Images may arrive one by one, so all of a frame are drawn together. */
  const onArrived = () => {
    pending ??= requestAnimationFrame(() => {
      pending = undefined;
      redraw();
    });
  };
  const images = createImageStore(geometry.images, onArrived);
  const exactCanvas: ExactCanvas = {
    draw(view, drawing) {
      redraw = () => exactCanvas.draw(view, drawing);
      const { cx, cy, scale } = view;
      const behind = backdropIn(view, { width: container.clientWidth, height: container.clientHeight });
      const hasNothing = !drawing && behind.length === 0;
      if (hasNothing && isEmpty) return;
      const ratio = devicePixelRatio;
      matchSize(canvas, container, ratio);
      context.setTransform(1, 0, 0, 1, 0, 0);
      context.clearRect(0, 0, canvas.width, canvas.height);
      isEmpty = hasNothing;
      const zoom = scale * unit * ratio;
      const x = canvas.width / 2 + (left - cx) * scale * ratio;
      const y = canvas.height / 2 - (bottom - cy) * scale * ratio;
      if (turned) context.setTransform(0, -zoom, -zoom, 0, x, y);
      else context.setTransform(zoom, 0, 0, -zoom, x, y);
      const all = [...behind, ...(drawing ?? [])];
      if (geometry.images.size > 0) images.use(imagesIn(all));
      for (const steps of all) paintSteps(context, steps, images.get);
    },
    setBackdrop: (backdrop) => void (backdropIn = createBackdrop(backdrop)),
    destroy() {
      if (pending !== undefined) cancelAnimationFrame(pending);
      images.destroy();
      canvas.remove();
    },
  };
  return exactCanvas;
}
