// Runs inside the page, so nothing here may use anything declared outside the function that uses it.

export interface Step {
  /** When the step ends, as a share of the whole path. */
  end: number;
  /** Pixels moved sideways since the start of the path. */
  pan: number;
  /** Zoom compared with the fitted view. */
  zoom: number;
}
export interface Drive {
  steps: Step[];
  durationMs: number;
  /** The point that stays still when zooming, as shares of the drawing area. */
  focus: { x: number; y: number };
}

/** Notes when a file is chosen and when the graph is first shown. */
export function watchFirstView(): void {
  const state = globalThis as unknown as { chosenAt: number; shownAt?: number };
  const status = document.getElementById('status')!;
  document.getElementById('file')!.addEventListener('change', () => (state.chosenAt = performance.now()), true);
  new MutationObserver(() => {
    if (status.dataset['status'] === 'ready') state.shownAt ??= performance.now();
  }).observe(status, { attributes: true });
}

/** Zooms and pans with the events a mouse would send. Returns the time of every frame. */
export async function followPath({ steps, durationMs, focus }: Drive): Promise<number[]> {
  const target = document.querySelector<HTMLElement>('#stage [tabindex="0"]')!;
  const { left, top, width, height } = target.getBoundingClientRect();
  const clientX = left + width * focus.x;
  const clientY = top + height * focus.y;
  const nextFrame = () => new Promise<number>((resolve) => requestAnimationFrame(resolve));
  const at = (progress: number) => {
    const index = steps.findIndex(({ end }) => progress <= end);
    const to = steps[index]!;
    const from = steps[index - 1] ?? { end: 0, pan: 0, zoom: 1 };
    const share = (progress - from.end) / (to.end - from.end);
    return { pan: from.pan + (to.pan - from.pan) * share, zoom: from.zoom * (to.zoom / from.zoom) ** share };
  };
  const send = (type: string, pan: number) =>
    // Chrome always calls the mouse pointer 1.
    target.dispatchEvent(new PointerEvent(type, { pointerId: 1, button: 0, clientX: clientX + pan, clientY, bubbles: true }));

  let wasHidden = document.hidden;
  document.addEventListener('visibilitychange', () => (wasHidden = true));
  const start = await nextFrame();
  const times = [start];
  let last = at(0);
  send('pointerdown', 0);
  while (times.at(-1)! - start < durationMs) {
    const now = at(Math.min(1, (times.at(-1)! - start) / durationMs));
    if (now.pan !== last.pan) send('pointermove', now.pan);
    if (now.zoom !== last.zoom) {
      // The viewer zooms by e^(-0.002 * deltaY).
      const deltaY = -Math.log(now.zoom / last.zoom) / 0.002;
      target.dispatchEvent(new WheelEvent('wheel', { deltaY, clientX, clientY, bubbles: true, cancelable: true }));
    }
    last = now;
    times.push(await nextFrame());
  }
  send('pointerup', last.pan);
  if (wasHidden) throw new Error('The window was hidden during the run, so Chrome slowed it down. Keep it visible.');
  return times;
}

/** Pixels with anything on them on the canvas that holds labels. */
export function countLabelPixels(): number {
  const canvas = [...document.querySelectorAll<HTMLCanvasElement>('#stage canvas')].at(-1)!;
  const copy = new OffscreenCanvas(canvas.width, canvas.height).getContext('2d')!;
  copy.drawImage(canvas, 0, 0);
  const { data } = copy.getImageData(0, 0, canvas.width, canvas.height);
  return data.filter((value, i) => i % 4 === 3 && value > 0).length;
}

export async function describeDisplay() {
  const gl = document.createElement('canvas').getContext('webgl2')!;
  const info = gl.getExtension('WEBGL_debug_renderer_info')!;
  const gpu = String(gl.getParameter(info.UNMASKED_RENDERER_WEBGL));
  gl.getExtension('WEBGL_lose_context')!.loseContext();
  const nextFrame = () => new Promise<number>((resolve) => requestAnimationFrame(resolve));
  const times: number[] = [];
  while (times.length < 61) times.push(await nextFrame());
  const gaps = times.slice(1).map((time, i) => time - times[i]!).sort((a, b) => a - b);
  const { clientWidth, clientHeight } = document.getElementById('stage')!;
  return { gpu, hz: Math.round(1000 / gaps[30]!), pixelRatio: devicePixelRatio, size: `${clientWidth}x${clientHeight}` };
}
