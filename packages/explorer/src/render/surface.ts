import type { SceneData } from '../data/extract.js';
import type { View } from '../logic/camera.js';
import { type Marks, NO_MARKS } from '../logic/marks.js';

/** One WebGL canvas with the graph on it. While something else draws the graph, it shows only the marks. */
export interface Surface {
  /** Settles when the graph is first drawn, or cannot be. */
  readonly ready: Promise<void>;
  setView(view: View, marksOnly: boolean): void;
  setScene(scene: SceneData, marks: Marks): void;
  setMarks(marks: Marks): void;
  /** May itself report a lost context. */
  destroy(): void;
}

export interface SurfaceEvents {
  onLost(): void;
  onError(error: Error): void;
}

export interface SurfaceState {
  scene: SceneData;
  view: View;
  marks: Marks;
  marksOnly: boolean;
}

export type StartSurface = (state: SurfaceState, events: SurfaceEvents) => Surface;

const LOST_WHILE_STARTING = 'The WebGL context was lost before the graph could be drawn.';

/**
 * Keeps one surface alive. deck.gl stays blank after its WebGL context is lost, so a lost
 * surface is replaced by a new one with the same graph, camera and marks.
 */
export function keepSurface(start: StartSurface, onError: (error: Error) => void) {
  let current: Surface | undefined;
  let scene: SceneData;
  let view: View;
  let marks = NO_MARKS;
  let marksOnly = false;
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
    const surface = start({ scene, view, marks, marksOnly }, { onLost: whenCurrent(replace), onError: whenCurrent(onError) });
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
    mount(...initial: [scene: SceneData, view: View, marksOnly: boolean]): Promise<void> {
      [scene, view, marksOnly] = initial;
      return new Promise((resolve, reject) => {
        mountSettled = { resolve, reject };
        tryBegin();
      });
    },
    setView(...next: [view: View, marksOnly: boolean]): void {
      [view, marksOnly] = next;
      current?.setView(...next);
    },
    setScene(...next: [scene: SceneData, marks: Marks]): void {
      [scene, marks] = next;
      current?.setScene(...next);
    },
    setMarks(next: Marks): void {
      marks = next;
      current?.setMarks(next);
    },
    destroy(): void {
      end();
      mountSettled.resolve();
    },
  };
}
