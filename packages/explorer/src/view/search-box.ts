import { element, PANEL_STYLE, sideStyle } from './elements.js';

export interface SearchBoxHandlers {
  /** The user asked for the box with its button. */
  open(): void;
  input(text: string): void;
  /** To the next match, or with -1 the one before. */
  step(by: 1 | -1): void;
  /** The user clicked a match in the list. */
  choose(place: number): void;
}

export interface SearchBox {
  readonly text: string;
  /** Shows the button that opens the box. */
  setAvailable(isAvailable: boolean): void;
  open(): void;
  close(): void;
  setResults(names: readonly string[], status: string): void;
  /** Marks a match in the list. Those past the end of the list are only counted. */
  setCurrent(place: number, status: string): void;
  destroy(): void;
}

const STEPS: Record<string, 1 | -1> = { ArrowDown: 1, ArrowUp: -1 };
const CURRENT_COLOR = '#dbe9ff';
let boxes = 0;

function createParts() {
  const button = element('button', 'Search', {
    ...sideStyle('left'), position: 'absolute', padding: '4px 10px', font: '13px sans-serif', color: '#222',
    background: '#fff', border: '1px solid #bbb', borderRadius: '4px', cursor: 'pointer',
  });
  button.type = 'button';
  button.title = 'Search (/ or Ctrl+F)';
  const box = element('section', '', { ...PANEL_STYLE, ...sideStyle('left'), overflow: 'auto', padding: '8px' });
  box.setAttribute('role', 'search');
  const input = element('input', '', {
    width: '100%', boxSizing: 'border-box', padding: '4px 6px', font: '13px sans-serif', color: '#222',
    background: '#fff', border: '1px solid #888', borderRadius: '3px',
  });
  input.type = 'text';
  input.placeholder = 'Name or value, or HOST=value';
  input.autocomplete = 'off';
  input.spellcheck = false;
  const status = element('div', '', { margin: '6px 2px 0', color: '#555' });
  status.setAttribute('role', 'status');
  const list = element('ul', '', {
    margin: '4px 0 0', padding: '0', listStyle: 'none', maxHeight: '240px', overflow: 'auto', overflowWrap: 'anywhere',
  });
  list.id = `dot-explorer-results-${++boxes}`;
  list.setAttribute('role', 'listbox');
  list.setAttribute('aria-label', 'Matches');
  input.setAttribute('role', 'combobox');
  input.setAttribute('aria-label', 'Search nodes');
  input.setAttribute('aria-controls', list.id);
  input.setAttribute('aria-expanded', 'false');
  box.append(input, status, list);
  button.hidden = box.hidden = true;
  return { button, box, input, status, list };
}

function createRow(list: HTMLElement, name: string, place: number): HTMLElement {
  const row = element('li', name || '""', { padding: '3px 6px', cursor: 'pointer' });
  row.id = `${list.id}-${place}`;
  row.setAttribute('role', 'option');
  row.setAttribute('aria-selected', 'false');
  return row;
}

type Parts = ReturnType<typeof createParts>;

function listen({ button, input, list }: Parts, handlers: SearchBoxHandlers): void {
  button.addEventListener('click', handlers.open);
  input.addEventListener('input', () => handlers.input(input.value));
  input.addEventListener('keydown', (event) => {
    // While an input method is composing, Enter belongs to it.
    if (event.isComposing) return;
    const step = event.key === 'Enter' ? (event.shiftKey ? -1 : 1) : STEPS[event.key];
    if (!step) return;
    event.preventDefault();
    handlers.step(step);
  });
  // Keep the focus in the input, so that Enter goes on from the match that was clicked.
  list.addEventListener('mousedown', (event) => event.preventDefault());
  list.addEventListener('click', ({ target }) => {
    const place = [...list.children].indexOf(target as Element);
    if (place >= 0) handlers.choose(place);
  });
}

/** The search box and its button. It knows nothing about graphs. */
export function createSearchBox(parent: HTMLElement, handlers: SearchBoxHandlers): SearchBox {
  const parts = createParts();
  const { button, box, input, status, list } = parts;
  listen(parts, handlers);
  parent.append(button, box);
  let current: Element | undefined;

  const mark = (row: Element | undefined) => {
    current?.setAttribute('aria-selected', 'false');
    (current as HTMLElement | undefined)?.style.removeProperty('background');
    current = row;
    if (!row) return input.removeAttribute('aria-activedescendant');
    row.setAttribute('aria-selected', 'true');
    (row as HTMLElement).style.background = CURRENT_COLOR;
    input.setAttribute('aria-activedescendant', row.id);
    row.scrollIntoView({ block: 'nearest' });
  };
  return {
    get text() {
      return input.value;
    },
    setAvailable(isAvailable) {
      button.hidden = !isAvailable;
    },
    open() {
      box.hidden = false;
      input.focus();
      input.select();
    },
    close() {
      box.hidden = true;
    },
    setResults(names, text) {
      mark(undefined);
      list.replaceChildren(...names.map((name, place) => createRow(list, name, place)));
      input.setAttribute('aria-expanded', String(names.length > 0));
      status.textContent = text;
    },
    setCurrent(place, text) {
      mark(list.children[place]);
      status.textContent = text;
    },
    destroy() {
      button.remove();
      box.remove();
    },
  };
}
