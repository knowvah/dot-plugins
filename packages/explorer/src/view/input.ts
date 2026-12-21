import type { Point } from '../logic/camera.js';

export interface InputHandlers {
  /** Move the graph by this many pixels. */
  pan(dx: number, dy: number): void;
  /** `cursor` is in pixels from the top left of the element. */
  zoom(cursor: Point, factor: number): void;
  /** Show the whole graph. */
  fit(): void;
}

const WHEEL_SPEED = 0.002;
/** Browsers report a trackpad pinch as a wheel event with Ctrl, and with much smaller steps. */
const PINCH_SPEED = 0.01;
const PIXELS_PER_LINE = 16;
const PIXELS_PER_PAGE = 800;
const KEY_PAN = 60;
const KEY_ZOOM = 1.25;

const KEY_PANS: Record<string, readonly [number, number]> = {
  ArrowLeft: [KEY_PAN, 0],
  ArrowRight: [-KEY_PAN, 0],
  ArrowUp: [0, KEY_PAN],
  ArrowDown: [0, -KEY_PAN],
};
const KEY_ZOOMS: Record<string, number> = { '+': KEY_ZOOM, '=': KEY_ZOOM, '-': 1 / KEY_ZOOM };
const FIT_KEY = '0';

function wheelPixels({ deltaY, deltaMode }: WheelEvent): number {
  if (deltaMode === WheelEvent.DOM_DELTA_LINE) return deltaY * PIXELS_PER_LINE;
  if (deltaMode === WheelEvent.DOM_DELTA_PAGE) return deltaY * PIXELS_PER_PAGE;
  return deltaY;
}

const middleOf = (points: Point[]): Point => ({
  x: points.reduce((sum, { x }) => sum + x, 0) / points.length,
  y: points.reduce((sum, { y }) => sum + y, 0) / points.length,
});
const spreadOf = ([a, b]: Point[]) => (a && b ? Math.hypot(a.x - b.x, a.y - b.y) : 0);

/** One pointer drags. Two also zoom, about the point between them. */
function pointerListeners(element: HTMLElement, place: (event: MouseEvent) => Point, handlers: InputHandlers) {
  const down = new Map<number, Point>();
  const release = ({ pointerId }: PointerEvent) => void down.delete(pointerId);
  return {
    pointerdown(event: PointerEvent) {
      if (event.button !== 0) return;
      element.setPointerCapture(event.pointerId);
      down.set(event.pointerId, place(event));
    },
    pointermove(event: PointerEvent) {
      if (!down.has(event.pointerId)) return;
      const before = [...down.values()];
      down.set(event.pointerId, place(event));
      const after = [...down.values()];
      const [from, to] = [middleOf(before), middleOf(after)];
      handlers.pan(to.x - from.x, to.y - from.y);
      const [oldSpread, newSpread] = [spreadOf(before), spreadOf(after)];
      if (oldSpread > 0 && newSpread > 0) handlers.zoom(to, newSpread / oldSpread);
    },
    pointerup: release,
    pointercancel: release,
  };
}

function handleKey(event: KeyboardEvent, middle: () => Point, handlers: InputHandlers): void {
  if (event.ctrlKey || event.metaKey || event.altKey) return;
  const pan = KEY_PANS[event.key];
  const zoom = KEY_ZOOMS[event.key];
  if (pan) handlers.pan(...pan);
  else if (zoom) handlers.zoom(middle(), zoom);
  else if (event.key === FIT_KEY) handlers.fit();
  else return;
  event.preventDefault();
}

/** Turns pointer, wheel and keyboard events into camera moves. Returns a function that stops it. */
export function attachInput(element: HTMLElement, handlers: InputHandlers): () => void {
  const place = ({ clientX, clientY }: MouseEvent): Point => {
    const { left, top } = element.getBoundingClientRect();
    return { x: clientX - left, y: clientY - top };
  };
  const middle = (): Point => {
    const { width, height } = element.getBoundingClientRect();
    return { x: width / 2, y: height / 2 };
  };
  const listeners = {
    ...pointerListeners(element, place, handlers),
    wheel(event: WheelEvent) {
      event.preventDefault();
      const speed = event.ctrlKey ? PINCH_SPEED : WHEEL_SPEED;
      handlers.zoom(place(event), Math.exp(-wheelPixels(event) * speed));
    },
    keydown: (event: KeyboardEvent) => handleKey(event, middle, handlers),
  };
  const controller = new AbortController();
  for (const [type, listener] of Object.entries(listeners)) {
    // Not passive, because the wheel must not scroll the page as well.
    element.addEventListener(type, listener as EventListener, { signal: controller.signal, passive: false });
  }
  return () => controller.abort();
}
