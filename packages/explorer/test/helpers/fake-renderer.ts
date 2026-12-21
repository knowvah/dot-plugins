import { type Mock, vi } from 'vitest';
import type { SceneData } from '../../src/data/extract.js';
import type { PlacedArrow } from '../../src/logic/arrows.js';
import type { View } from '../../src/logic/camera.js';
import type { PlacedLabel } from '../../src/logic/labels.js';
import type { CreateRenderer, Renderer } from '../../src/render/renderer.js';

export interface FakeRenderer extends Renderer {
  scene?: SceneData;
  views: View[];
  labels: readonly PlacedLabel[];
  arrows: readonly PlacedArrow[];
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
      labels: [],
      arrows: [],
      mount(_, scene, view) {
        renderer.scene = scene;
        renderer.views.push(view);
        return mount();
      },
      setView: (view) => void renderer.views.push(view),
      setLabels: (labels) => void (renderer.labels = labels),
      setArrows: (arrows) => void (renderer.arrows = arrows),
      destroy: vi.fn<() => void>(),
      fail: onError,
    };
    all.push(renderer);
    return renderer;
  };
  return { all, create };
}
