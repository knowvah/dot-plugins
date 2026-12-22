import type { SceneData } from '../data/extract.js';
import type { PlacedArrow } from '../logic/arrows.js';
import type { View } from '../logic/camera.js';
import type { PlacedLabel } from '../logic/labels.js';
import type { Marks } from '../logic/marks.js';

/** Everything the viewer needs from a drawing library, so the library can be replaced. */
export interface Renderer {
  /** Resolves once the graph has been drawn. Rejects if it cannot be. */
  mount(container: HTMLElement, scene: SceneData, view: View): Promise<void>;
  setView(view: View): void;
  setMarks(marks: Marks): void;
  setLabels(labels: readonly PlacedLabel[]): void;
  setArrows(arrows: readonly PlacedArrow[]): void;
  destroy(): void;
}

/** `onError` gets failures that happen after `mount` has resolved. */
export type CreateRenderer = (onError: (error: Error) => void) => Renderer;
