import type { DataClient } from '../data/client.js';
import type { SceneData } from '../data/extract.js';
import { type Point, shiftClearOf } from '../logic/camera.js';
import { type Marks, NO_MARKS, selectedNodes } from '../logic/marks.js';
import { closestNode, type Item, type PickSource } from '../logic/pick.js';
import type { Renderer } from '../render/renderer.js';
import { createDetailsPanel } from './details-panel.js';
import { createFocusMode } from './focus.js';
import { type Aim, type SceneView, showScene } from './scene-view.js';

export interface GraphParts {
  /** Holds the stage, and the panels over it. */
  root: HTMLElement;
  stage: HTMLElement;
  renderer: Renderer;
  source: PickSource;
  client: Pick<DataClient, 'details' | 'drawings' | 'focus'>;
  /** The graph is now shown around a node, or as in the file. */
  onFocusChanged(isOn: boolean): void;
}

export interface GraphView extends Pick<SceneView, 'ready' | 'glide' | 'fit' | 'destroy'> {
  /** Highlights these nodes. */
  setMatches(nodes: Uint32Array): void;
  /** Selects a node and brings it to the middle. */
  jumpTo(node: number): void;
  /** Shows the graph around the selected node, or the one closest to the middle, or as in the file again. */
  toggleFocus(): void;
}

/** Space left between the details and the item they describe. */
const CLEARANCE = 40;

/** An empty name is valid in DOT, and would leave nothing to see. */
const shown = (name: string) => name || '""';

function titleOf({ directed }: SceneData, { kind }: Item, names: string[]): string {
  return names.map(shown).join(kind === 'node' ? '' : directed ? ' → ' : ' — ');
}

/** Shows an open graph, with one selected item and its details. */
export function showGraph({ root, stage, renderer, source, client, onFocusChanged }: GraphParts): GraphView {
  const { scene } = source;
  let marks = NO_MARKS;

  const setMarks = (next: Partial<Marks>) => {
    marks = { ...marks, ...next };
    view.setMarks(marks);
  };
  /** `at` is where the item is on the stage. */
  const select = async (item: Item | undefined, at?: Point): Promise<void> => {
    setMarks({ selected: item });
    if (!item) return panel.hide();
    const details = await client.details({ ...item, nodes: selectedNodes(scene, marks) });
    // The selection may have changed or been cleared while waiting.
    if (!details || marks.selected !== item) return;
    panel.show(titleOf(scene, item, details.names), details.attributes);
    if (at) keepClear(at);
  };
  const keepClear = (at: Point) => {
    const shift = shiftClearOf(panel.corner(), at, CLEARANCE);
    if (shift !== 0) view.pan(shift, 0);
  };
  /** Selects a node at once, and moves the focus to it when the worker is ready. */
  const focusOn = async (index: number, aim: Aim): Promise<void> => {
    const item: Item = { kind: 'node', index };
    const [at] = await Promise.all([focus.moveTo(index, aim), select(item)]);
    if (at && marks.selected === item) keepClear(at);
  };
  const onPick = (item: Item | undefined, point: Point) => {
    if (item && focus.isOn()) void focusOn(item.index, 'keep');
    else void select(item, point);
  };
  const toggleFocus = () => {
    if (focus.isOn()) return focus.turnOff();
    const [selected] = selectedNodes(scene, marks);
    if (selected !== undefined) return void focusOn(selected, 'keep');
    const closest = closestNode(scene, view.middle());
    if (closest !== undefined) void focus.moveTo(closest, 'keep');
  };
  const panel = createDetailsPanel(root, () => {
    void select(undefined);
    stage.focus();
  });
  const view = showScene({ stage, renderer, source, client, onPick, onToggleFocus: toggleFocus });
  const focus = createFocusMode({ stage, client, view, onChange: onFocusChanged });
  return {
    ready: view.ready,
    glide: view.glide,
    fit: view.fit,
    setMatches: (matches) => setMarks({ matches }),
    jumpTo(index) {
      if (focus.isOn()) void focusOn(index, 'middle');
      else void select({ kind: 'node', index }, view.centre(index));
    },
    toggleFocus,
    destroy() {
      marks = NO_MARKS;
      focus.destroy();
      panel.destroy();
      view.destroy();
    },
  };
}
