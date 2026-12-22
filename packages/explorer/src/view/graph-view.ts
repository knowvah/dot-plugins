import type { DataClient } from '../data/client.js';
import type { SceneData } from '../data/extract.js';
import { NO_MARKS, selectedNodes } from '../logic/marks.js';
import type { Item, PickSource } from '../logic/pick.js';
import type { Renderer } from '../render/renderer.js';
import { createDetailsPanel } from './details-panel.js';
import { type SceneView, showScene } from './scene-view.js';

export interface GraphParts {
  /** Holds the stage, and the panels over it. */
  root: HTMLElement;
  stage: HTMLElement;
  renderer: Renderer;
  source: PickSource;
  client: Pick<DataClient, 'details'>;
}

/** An empty name is valid in DOT, and would leave nothing to see. */
const shown = (name: string) => name || '""';

function titleOf({ directed }: SceneData, { kind }: Item, names: string[]): string {
  return names.map(shown).join(kind === 'node' ? '' : directed ? ' → ' : ' — ');
}

/** Shows an open graph, with one selected item and its details. */
export function showGraph({ root, stage, renderer, source, client }: GraphParts): Omit<SceneView, 'setMarks'> {
  const { scene } = source;
  let selected: Item | undefined;

  const select = async (item: Item | undefined): Promise<void> => {
    selected = item;
    const marks = { ...NO_MARKS, selected };
    view.setMarks(marks);
    if (!item) return panel.hide();
    const details = await client.details({ ...item, nodes: selectedNodes(scene, marks) });
    // The selection may have changed or been cleared while waiting.
    if (details && selected === item) panel.show(titleOf(scene, item, details.names), details.attributes);
  };
  const panel = createDetailsPanel(root, () => {
    void select(undefined);
    stage.focus();
  });
  const view = showScene({ stage, renderer, source, onPick: (item) => void select(item) });
  return {
    ready: view.ready,
    destroy() {
      selected = undefined;
      panel.destroy();
      view.destroy();
    },
  };
}
