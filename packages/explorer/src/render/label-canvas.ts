import type { PlacedArrow } from '../logic/arrows.js';
import type { PlacedLabel } from '../logic/labels.js';
import { ARROW_LENGTH } from '../logic/sizes.js';
import { ARROW_COLOR, fillParent, LABEL_COLOR, LABEL_FONT } from './style.js';

/** Measures text in the font that labels are drawn with. */
export function createTextMeasurer(): (text: string) => number {
  const context = document.createElement('canvas').getContext('2d')!;
  context.font = LABEL_FONT;
  return (text) => context.measureText(text).width;
}

export interface LabelCanvas {
  setLabels(labels: readonly PlacedLabel[]): void;
  /** Arrows are drawn under the labels. */
  setArrows(arrows: readonly PlacedArrow[]): void;
  destroy(): void;
}

const ARROW_HALF_WIDTH = 3;

/** All in one path, because filling once is much faster than filling each. */
function drawArrows(context: CanvasRenderingContext2D, arrows: readonly PlacedArrow[]): void {
  context.beginPath();
  for (const { x, y, dx, dy } of arrows) {
    const back = { x: x - dx * ARROW_LENGTH, y: y - dy * ARROW_LENGTH };
    context.moveTo(x, y);
    context.lineTo(back.x - dy * ARROW_HALF_WIDTH, back.y + dx * ARROW_HALF_WIDTH);
    context.lineTo(back.x + dy * ARROW_HALF_WIDTH, back.y - dx * ARROW_HALF_WIDTH);
    context.closePath();
  }
  context.fillStyle = ARROW_COLOR;
  context.fill();
}

/** A 2D canvas above the graph. Text from the file is only ever drawn, so it cannot become HTML. */
export function createLabelCanvas(container: HTMLElement): LabelCanvas {
  const canvas = document.createElement('canvas');
  fillParent(canvas);
  canvas.style.pointerEvents = 'none';
  container.append(canvas);
  const context = canvas.getContext('2d')!;
  let labels: readonly PlacedLabel[] = [];
  let arrows: readonly PlacedArrow[] = [];

  /** Setting the size clears a canvas and resets its font, so only do it when the size changes. */
  const matchSize = (ratio: number) => {
    const width = Math.round(container.clientWidth * ratio);
    const height = Math.round(container.clientHeight * ratio);
    if (canvas.width !== width) canvas.width = width;
    if (canvas.height !== height) canvas.height = height;
  };
  const draw = () => {
    const ratio = devicePixelRatio;
    matchSize(ratio);
    context.setTransform(ratio, 0, 0, ratio, 0, 0);
    context.clearRect(0, 0, container.clientWidth, container.clientHeight);
    drawArrows(context, arrows);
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
    setArrows(next) {
      if (next.length === 0 && arrows.length === 0) return;
      arrows = next;
      draw();
    },
    destroy() {
      observer.disconnect();
      canvas.remove();
    },
  };
}
