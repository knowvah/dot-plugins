import { type View, viewBetween } from '../logic/camera.js';
import type { Layout } from './layout.js';

const DURATION_MS = 450;

/** Slow at both ends. */
const eased = (part: number) => part * part * (3 - 2 * part);

export interface Transition {
  /** How the graph looks at a time given by the browser. The view is missing once the user has moved the graph. */
  at(now: number): { layout: Layout; view: View | undefined; isDone: boolean };
  /** Where the camera is going. */
  target: View | undefined;
}

export interface Change {
  during(part: number): Layout;
  after: Layout;
  from: View;
  to: View;
}

/** Glides from one layout, and one view, to another. The first frame starts the clock. */
export function createTransition({ during, after, from, to }: Change): Transition {
  let start: number | undefined;
  const transition: Transition = {
    target: to,
    at(now) {
      start ??= now;
      const part = Math.min((now - start) / DURATION_MS, 1);
      const { target } = transition;
      if (part === 1) return { layout: after, view: target, isDone: true };
      return { layout: during(eased(part)), view: target && viewBetween(from, target, eased(part)), isDone: false };
    },
  };
  return transition;
}
