import type { DataClient } from '../data/client.js';
import type { SearchResult } from '../data/protocol.js';
import { countText, placeText, stepTo } from '../logic/matches.js';
import type { GraphView } from './graph-view.js';
import { createSearchBox } from './search-box.js';

const NOTHING: SearchResult = { nodes: new Uint32Array(), names: [] };

export interface SearchParts {
  root: HTMLElement;
  stage: HTMLElement;
  client: Pick<DataClient, 'search'>;
}

const isFind = ({ key, ctrlKey, metaKey, altKey, shiftKey }: KeyboardEvent) =>
  key.toLowerCase() === 'f' && (ctrlKey || metaKey) && !altKey && !shiftKey;
const isSlash = ({ key, ctrlKey, metaKey, altKey, target }: KeyboardEvent) =>
  key === '/' && !ctrlKey && !metaKey && !altKey && !(target instanceof HTMLInputElement);

/** Searches the open graph. It outlives a graph, so that opening the file again repeats the search. */
export function createSearch({ root, stage, client }: SearchParts) {
  let graph: GraphView | undefined;
  let isOpen = false;
  let result = NOTHING;
  let place = -1;
  /** Settles when the last search has been answered. */
  let searching = Promise.resolve();

  const show = (found: SearchResult, status: string) => {
    result = found;
    place = -1;
    graph?.setMatches(found.nodes);
    box.setResults(found.names, status);
  };
  const run = async (): Promise<void> => {
    const { text } = box;
    if (text === '') return show(NOTHING, '');
    const asked = graph;
    const found = await client.search(text);
    // Something else may have been typed, closed or opened while waiting.
    if (!found || !isOpen || asked !== graph || text !== box.text) return;
    show(found, countText(found.nodes.length, found.names.length));
  };
  const search = () => void (searching = run());
  const goTo = (next: number) => {
    place = next;
    graph?.jumpTo(result.nodes[place]!);
    box.setCurrent(place, placeText(place, result.nodes.length));
  };
  const open = () => {
    if (!graph) return;
    const wasOpen = isOpen;
    isOpen = true;
    box.open();
    if (!wasOpen) search();
  };
  const close = () => {
    isOpen = false;
    show(NOTHING, '');
    box.close();
    stage.focus();
  };
  const box = createSearchBox(root, {
    open,
    input: search,
    async step(by) {
      await searching;
      const { length } = result.nodes;
      if (length > 0) goTo(stepTo(place, by, length));
    },
    choose: goTo,
  });
  const onKey = (event: KeyboardEvent) => {
    if (event.defaultPrevented) return;
    if (graph && (isFind(event) || isSlash(event))) open();
    else if (event.key === 'Escape' && isOpen && !event.isComposing) close();
    else return;
    event.preventDefault();
  };
  root.addEventListener('keydown', onKey);

  return {
    /** Offers the search for a graph, and repeats the last one if the box is open. */
    attach(next: GraphView): void {
      graph = next;
      box.setAvailable(true);
      if (isOpen) search();
    },
    detach(): void {
      graph = undefined;
      box.setAvailable(false);
      show(NOTHING, '');
    },
    destroy(): void {
      root.removeEventListener('keydown', onKey);
      box.destroy();
    },
  };
}
