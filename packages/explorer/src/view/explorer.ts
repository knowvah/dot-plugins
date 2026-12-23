import type { DataClient, LoadResult } from '../data/client.js';
import { openIndex } from '../data/spatial.js';
import type { CreateRenderer } from '../render/renderer.js';
import { fillParent } from '../render/style.js';
import type { Explorer, OpenOptions, OpenResult } from '../types.js';
import { activateOnFocus } from './activation.js';
import { type GraphView, showGraph } from './graph-view.js';
import { createMessages, errorText, needsLayoutText } from './messages.js';
import { createSearch } from './search.js';

export interface ViewerParts {
  client: DataClient;
  createRenderer: CreateRenderer;
  onError(error: Error): void;
  clickToActivate?: boolean;
}

const CANCELLED: OpenResult = { status: 'cancelled' };
const LAYOUT_CANCELLED = 'The layout was cancelled.';

/** Runs the host's layout. Resolves `cancelled` as soon as `signal` aborts, even if the host is slow to stop. */
async function runLayout(layout: NonNullable<OpenOptions['layout']>, signal: AbortSignal) {
  const aborted = new Promise<undefined>((resolve) =>
    signal.addEventListener('abort', () => resolve(undefined), { once: true }));
  try {
    const bytes = await Promise.race([layout(signal), aborted]);
    return bytes ?? ({ type: 'cancelled' } as const);
  } catch (error) {
    return { type: 'error', message: error instanceof Error ? error.message : String(error) } as const;
  }
}

function createElements(container: HTMLElement) {
  const root = document.createElement('div');
  Object.assign(root.style, {
    position: 'relative', width: '100%', height: '100%', overflow: 'hidden', background: '#fff',
  });
  const stage = document.createElement('div');
  fillParent(stage);
  // The browser must not scroll or zoom the page when the graph is dragged or pinched.
  stage.style.touchAction = 'none';
  stage.tabIndex = 0;
  stage.setAttribute('role', 'application');
  stage.setAttribute('aria-label', 'Graph. Arrow keys move, plus and minus zoom, zero shows everything, slash searches.');
  root.append(stage);
  container.append(root);
  return { root, stage };
}

/** The viewer, with its worker client and renderer passed in so tests can replace them. */
export function createViewer(container: HTMLElement, parts: ViewerParts): Explorer {
  const { client, createRenderer, onError } = parts;
  const { root, stage } = createElements(container);
  if (parts.clickToActivate) activateOnFocus(root, stage);
  const messages = createMessages(root);
  const search = createSearch({ root, stage, client });
  let graph: GraphView | undefined;
  /** The open in progress. Compared after every wait, because another call may have replaced it. */
  let opening: symbol | undefined;
  let layingOut: AbortController | undefined;
  let disposed = false;

  const closeGraph = () => {
    client.close();
    search.detach();
    graph?.destroy();
    graph = undefined;
  };
  const stopOpening = () => {
    if (!opening) return;
    opening = undefined;
    layingOut?.abort();
    closeGraph();
    messages.clear();
  };
  const fail = (error: { message: string; line?: number; column?: number }): OpenResult => {
    closeGraph();
    messages.show(errorText(error));
    return { status: 'error', ...error };
  };
  const draw = async (id: symbol, { scene, index, edgeIndex }: LoadResult & { type: 'ready' }): Promise<OpenResult> => {
    messages.progress('drawing');
    const renderer = createRenderer((error) => {
      messages.show(error.message);
      onError(error);
    });
    try {
      const source = { scene, nodes: openIndex(index), edges: openIndex(edgeIndex) };
      graph = showGraph({ root, stage, renderer, source, client });
      await graph.ready;
    } catch (error) {
      return opening === id ? fail({ message: (error as Error).message }) : CANCELLED;
    }
    if (opening !== id) return CANCELLED;
    messages.clear();
    search.attach(graph);
    return { status: 'ready', nodes: scene.nodeCount, edges: scene.edgeCount };
  };
  const finish = (id: symbol, result: LoadResult): OpenResult | Promise<OpenResult> => {
    switch (result.type) {
      case 'ready':
        return draw(id, result);
      case 'needs-layout': {
        const { nodes, positioned } = result;
        messages.show(needsLayoutText(nodes, positioned));
        return { status: 'needs-layout', nodes, positioned };
      }
      case 'error': {
        const { type: _, ...error } = result;
        return fail(error);
      }
      case 'cancelled':
        return CANCELLED;
    }
  };

  const load = (source: ArrayBuffer) => client.load(source, (step) => messages.progress(step));
  /** Loads the file, with one layout in between if it lacks positions and the host can add them. */
  const loadWithLayout = async (id: symbol, source: ArrayBuffer, { layout }: OpenOptions): Promise<LoadResult> => {
    const loaded = await load(source);
    if (loaded.type !== 'needs-layout' || !layout || opening !== id) return loaded;
    layingOut = new AbortController();
    messages.progress('laying-out', () => {
      stopOpening();
      messages.show(LAYOUT_CANCELLED);
    });
    const laidOut = await runLayout(layout, layingOut.signal);
    if (opening !== id) return { type: 'cancelled' };
    return laidOut instanceof ArrayBuffer ? load(laidOut) : laidOut;
  };

  return {
    async open(source, options = {}) {
      if (disposed) return CANCELLED;
      stopOpening();
      closeGraph();
      const id = Symbol('open');
      opening = id;
      messages.progress('starting');
      const loaded = await loadWithLayout(id, source, options);
      if (opening !== id) return CANCELLED;
      const result = await finish(id, loaded);
      if (opening === id) opening = undefined;
      return result;
    },
    cancel: stopOpening,
    dispose() {
      disposed = true;
      stopOpening();
      closeGraph();
      messages.destroy();
      search.destroy();
      root.remove();
    },
  };
}
