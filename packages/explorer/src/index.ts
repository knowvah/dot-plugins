import { createDataClient } from './data/client.js';
import { createDeckRenderer } from './render/deck.js';
import type { Explorer, ExplorerOptions } from './types.js';
import { createViewer } from './view/explorer.js';

export type { ControlsCorner, Explorer, ExplorerOptions, OpenOptions, OpenResult } from './types.js';

/** Fills `container`, which needs a size of its own, with a viewer for one graph at a time. */
export function createExplorer(container: HTMLElement, options: ExplorerOptions): Explorer {
  const onError = (error: Error) => options.onError?.(error);
  const { createWorker, clickToActivate, controls, controlsCorner, onControlsMoved } = options;
  return createViewer(container, {
    client: createDataClient(() => createWorker('data'), onError),
    createRenderer: createDeckRenderer,
    onError,
    clickToActivate,
    controls,
    controlsCorner,
    onControlsMoved: (corner) => onControlsMoved?.(corner),
  });
}
