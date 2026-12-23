import type { SceneData } from '../data/extract.js';
import type { View } from '../logic/camera.js';
import type { PlacedLabel } from '../logic/labels.js';
import type { Marks } from '../logic/marks.js';
import type { Drawing } from '../logic/xdot.js';

/** Everything the viewer needs from a drawing library, so the library can be replaced. */
export interface Renderer {
  /** Resolves once the graph has been drawn. Rejects if it cannot be. */
  mount(container: HTMLElement, scene: SceneData, view: View, drawing?: Drawing): Promise<void>;
  /** Shows the drawing if there is one, else every node and curve in a simpler way. */
  setView(view: View, drawing?: Drawing): void;
  /** Replaces the graph, and with it the marks. The next `setView` shows it. */
  setScene(scene: SceneData, marks: Marks): void;
  setMarks(marks: Marks): void;
  setLabels(labels: readonly PlacedLabel[]): void;
  destroy(): void;
}

/** `onError` gets failures that happen after `mount` has resolved. */
export type CreateRenderer = (onError: (error: Error) => void) => Renderer;
