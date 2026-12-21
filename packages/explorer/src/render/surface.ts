import type { View } from '../logic/camera.js';

/** One WebGL canvas with the graph on it. */
export interface Surface {
  /** Settles when the graph is first drawn, or cannot be. */
  readonly ready: Promise<void>;
  setView(view: View): void;
  /** May itself report a lost context. */
  destroy(): void;
}

export interface SurfaceEvents {
  onLost(): void;
  onError(error: Error): void;
}

export type StartSurface = (view: View, events: SurfaceEvents) => Surface;

const LOST_WHILE_STARTING = 'The WebGL context was lost before the graph could be drawn.';

/**
 * Keeps one surface alive. deck.gl stays blank after its WebGL context is lost, so a lost
 * surface is replaced by a new one with the same camera.
 */
export function keepSurface(start: StartSurface, onError: (error: Error) => void) {
  let current: Surface | undefined;
  let view: View;
  let mountSettled = { resolve: () => {}, reject: (_: Error) => {} };
  let hasDrawn = false;

  const end = () => {
    // Forget the surface first, so that what it reports while ending is ignored.
    const ending = current;
    current = undefined;
    ending?.destroy();
  };
  const fail = (error: Error) => {
    end();
    if (hasDrawn) onError(error);
    else mountSettled.reject(error);
  };
  const begin = () => {
    let drawn = false;
    const whenCurrent = <T extends unknown[]>(action: (...args: T) => void) => (...args: T) => {
      if (current === surface) action(...args);
    };
    const replace = () => {
      if (!drawn) return fail(new Error(LOST_WHILE_STARTING));
      end();
      tryBegin();
    };
    const surface = start(view, { onLost: whenCurrent(replace), onError: whenCurrent(onError) });
    current = surface;
    const onDrawn = () => {
      drawn = hasDrawn = true;
      mountSettled.resolve();
    };
    surface.ready.then(whenCurrent(onDrawn), whenCurrent(fail));
  };
  const tryBegin = () => {
    try {
      begin();
    } catch (error) {
      fail(error as Error);
    }
  };

  return {
    mount(initial: View): Promise<void> {
      view = initial;
      return new Promise((resolve, reject) => {
        mountSettled = { resolve, reject };
        tryBegin();
      });
    },
    setView(next: View): void {
      view = next;
      current?.setView(next);
    },
    destroy(): void {
      end();
      mountSettled.resolve();
    },
  };
}
