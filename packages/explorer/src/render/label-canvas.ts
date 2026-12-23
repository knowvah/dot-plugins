import type { PlacedLabel } from '../logic/labels.js';
import { matchSize } from './canvas-size.js';
import { fillParent, LABEL_COLOR, LABEL_FONT } from './style.js';

/** Measures text in the font that labels are drawn with. */
export function createTextMeasurer(): (text: string) => number {
  const context = document.createElement('canvas').getContext('2d')!;
  context.font = LABEL_FONT;
  return (text) => context.measureText(text).width;
}

export interface LabelCanvas {
  setLabels(labels: readonly PlacedLabel[]): void;
  destroy(): void;
}

/** A 2D canvas above the graph. Text from the file is only ever drawn, so it cannot become HTML. */
export function createLabelCanvas(container: HTMLElement): LabelCanvas {
  const canvas = document.createElement('canvas');
  canvas.dataset['layer'] = 'labels';
  fillParent(canvas);
  canvas.style.pointerEvents = 'none';
  container.append(canvas);
  const context = canvas.getContext('2d')!;
  let labels: readonly PlacedLabel[] = [];

  const draw = () => {
    const ratio = devicePixelRatio;
    matchSize(canvas, container, ratio);
    context.setTransform(ratio, 0, 0, ratio, 0, 0);
    context.clearRect(0, 0, container.clientWidth, container.clientHeight);
    context.font = LABEL_FONT;
    context.textBaseline = 'middle';
    context.fillStyle = LABEL_COLOR;
    for (const { text, x, y } of labels) context.fillText(text, x, y);
  };
  const observer = new ResizeObserver(draw);
  observer.observe(container);

  return {
    setLabels(next) {
      labels = next;
      draw();
    },
    destroy() {
      observer.disconnect();
      canvas.remove();
    },
  };
}
