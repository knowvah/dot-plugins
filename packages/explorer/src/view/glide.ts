/** What can be held down. */
export type Motion = 'left' | 'right' | 'up' | 'down' | 'in' | 'out';

export interface Glide {
  /**
   * Starts a motion. One that is let go at once still makes a whole step. `isFast` holds until the next press.
   * Pressing again without letting go does nothing more, unless the reader prefers steps over motion.
   */
  press(motion: Motion, isFast: boolean): void;
  release(motion: Motion): void;
  /** Ends everything at once. */
  stop(): void;
}

export interface GlideHandlers {
  /** Move the graph by this many pixels. */
  pan(dx: number, dy: number): void;
  /** Zoom about the middle. */
  zoom(factor: number): void;
}

/** Which way the graph moves on screen. Looking to the left moves it to the right. */
const PANS: Partial<Record<Motion, readonly [number, number]>> = { left: [1, 0], right: [-1, 0], up: [0, 1], down: [0, -1] };
/** Pixels per millisecond. */
const PAN_SPEED = 0.9;
const FAST = 3;
/** The zoom changes by e to the power of this per millisecond. */
const ZOOM_SPEED = 0.0022;
/** One step, as a time: about 60 pixels, or a zoom of 1.25. */
const STEP_MS = { pan: 60 / PAN_SPEED, zoom: Math.log(1.25) / ZOOM_SPEED };
/** The first frame has no earlier one to measure from. */
const FIRST_FRAME_MS = 16;
/** After a pause, such as a slow frame, the graph must not jump. */
const LONGEST_FRAME_MS = 50;

const stepOf = (motion: Motion) => (PANS[motion] ? STEP_MS.pan : STEP_MS.zoom);
/** Whether the reader asked their system for less motion. */
export const prefersSteps = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

/** Moves the graph smoothly while something is held, at the same speed on any screen. */
export function createGlide({ pan, zoom }: GlideHandlers): Glide {
  /** Milliseconds of motion still to come, even if it is no longer held. */
  const owed = new Map<Motion, number>();
  const held = new Set<Motion>();
  let isFast = false;
  let frame: number | undefined;
  let last: number | undefined;

  const move = (motion: Motion, time: number) => {
    const direction = PANS[motion];
    const distance = time * PAN_SPEED * (isFast ? FAST : 1);
    if (direction) pan(direction[0] * distance, direction[1] * distance);
    else zoom(Math.exp((motion === 'in' ? 1 : -1) * ZOOM_SPEED * time));
  };
  const advance = (now: number) => {
    const passed = last === undefined ? FIRST_FRAME_MS : Math.min(now - last, LONGEST_FRAME_MS);
    last = now;
    for (const [motion, left] of owed) {
      const isHeld = held.has(motion);
      move(motion, isHeld ? passed : Math.min(passed, left));
      if (left > passed || isHeld) owed.set(motion, Math.max(0, left - passed));
      else owed.delete(motion);
    }
    frame = owed.size > 0 ? requestAnimationFrame(advance) : undefined;
    if (frame === undefined) last = undefined;
  };
  return {
    press(motion, fast) {
      isFast = fast;
      if (prefersSteps()) return move(motion, stepOf(motion));
      if (held.has(motion)) return;
      held.add(motion);
      owed.set(motion, (owed.get(motion) ?? 0) + stepOf(motion));
      frame ??= requestAnimationFrame(advance);
    },
    release: (motion) => void held.delete(motion),
    stop() {
      held.clear();
      owed.clear();
      if (frame !== undefined) cancelAnimationFrame(frame);
      frame = last = undefined;
    },
  };
}
