import { type Mock, vi } from 'vitest';
import type { SceneData } from '../../src/data/extract.js';
import type { View } from '../../src/logic/camera.js';
import type { PlacedLabel } from '../../src/logic/labels.js';
import { type Marks, NO_MARKS } from '../../src/logic/marks.js';
import type { Drawing } from '../../src/logic/xdot.js';
import type { CreateRenderer, Renderer } from '../../src/render/renderer.js';

export interface FakeRenderer extends Renderer {
  scene?: SceneData;
  views: View[];
  marks: Marks;
  labels: readonly PlacedLabel[];
  /** The last one shown, if any. */
  drawing: Drawing | undefined;
  destroy: Mock<() => void>;
  /** Reports a failure, as a real renderer would after mounting. */
  fail(error: Error): void;
}

/** Records what would be drawn. `mount` decides how mounting ends; by default it works at once. */
export function fakeRenderers(mount: () => Promise<void> = async () => {}) {
  const all: FakeRenderer[] = [];
  const create: CreateRenderer = (onError) => {
    const renderer: FakeRenderer = {
      views: [],
      marks: NO_MARKS,
      labels: [],
      drawing: undefined,
      mount(_, scene, view, drawing) {
        renderer.scene = scene;
        renderer.drawing = drawing;
        renderer.views.push(view);
        return mount();
      },
      setView(view, drawing) {
        renderer.views.push(view);
        renderer.drawing = drawing;
      },
      setScene(scene, marks) {
        renderer.scene = scene;
        renderer.marks = marks;
      },
      setMarks: (marks) => void (renderer.marks = marks),
      setLabels: (labels) => void (renderer.labels = labels),
      destroy: vi.fn<() => void>(),
      fail: onError,
    };
    all.push(renderer);
    return renderer;
  };
  return { all, create };
}
