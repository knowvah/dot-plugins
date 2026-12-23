import type { DataClient } from '../data/client.js';
import type { Point } from '../logic/camera.js';
import type { Aim, SceneView } from './scene-view.js';

export interface FocusParts {
  stage: HTMLElement;
  client: Pick<DataClient, 'focus'>;
  view: Pick<SceneView, 'focus' | 'unfocus'>;
  onChange(isOn: boolean): void;
}

/** Keeps detail around one node, and merges what is far from it. */
export function createFocusMode({ stage, client, view, onChange }: FocusParts) {
  let isOn = false;
  /** The node around which the graph is shown now, if any. */
  let current: number | undefined;
  let asked: symbol | undefined;

  const set = (next: boolean) => {
    if (next === isOn) return;
    isOn = next;
    onChange(isOn);
  };
  const setAsked = (question: symbol | undefined) => {
    asked = question;
    stage.style.cursor = question ? 'progress' : '';
  };
  const turnOff = () => {
    setAsked(undefined);
    set(false);
    if (current !== undefined) view.unfocus();
    current = undefined;
  };
  return {
    isOn: () => isOn,
    /** Resolves with where the node will be on the stage, or undefined if something else came first. */
    async moveTo(node: number, aim: Aim): Promise<Point | undefined> {
      const question = Symbol('focus');
      set(true);
      setAsked(question);
      const focused = await client.focus(node, current);
      if (asked !== question) return undefined;
      // The worker has ended, so there will be no answer.
      if (!focused) return void turnOff();
      setAsked(undefined);
      current = node;
      return view.focus(focused, aim);
    },
    turnOff,
    /** Forgets a question still waiting for its answer. */
    destroy: () => setAsked(undefined),
  };
}
