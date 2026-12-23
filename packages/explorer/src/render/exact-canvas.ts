import type { Frame } from '../data/geometry.js';
import type { View } from '../logic/camera.js';
import type { Drawing } from '../logic/xdot.js';
import { matchSize } from './canvas-size.js';
import { paintSteps } from './step-painter.js';
import { fillParent } from './style.js';

export interface ExactCanvas {
  /** Without a drawing it is transparent. */
  draw(view: View, drawing: Drawing | undefined): void;
  destroy(): void;
}

/** A 2D canvas with the drawing from the file. Text is only ever drawn, so it cannot become HTML. */
export function createExactCanvas(container: HTMLElement, { unit, left, bottom }: Frame): ExactCanvas {
  const canvas = document.createElement('canvas');
  // For tests: this is not the canvas of the graphics card.
  canvas.dataset['layer'] = 'exact';
  fillParent(canvas);
  container.append(canvas);
  const context = canvas.getContext('2d')!;
  let isEmpty = true;
  return {
    draw({ cx, cy, scale }, drawing) {
      if (!drawing && isEmpty) return;
      const ratio = devicePixelRatio;
      matchSize(canvas, container, ratio);
      context.setTransform(1, 0, 0, 1, 0, 0);
      context.clearRect(0, 0, canvas.width, canvas.height);
      isEmpty = !drawing;
      const zoom = scale * unit * ratio;
      const x = canvas.width / 2 + (left - cx) * scale * ratio;
      const y = canvas.height / 2 - (bottom - cy) * scale * ratio;
      context.setTransform(zoom, 0, 0, -zoom, x, y);
      for (const steps of drawing ?? []) paintSteps(context, steps);
    },
    destroy: () => canvas.remove(),
  };
}
