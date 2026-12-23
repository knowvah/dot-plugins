/**
 * `<dot-explorer src="graph.gv">` shows a large graph in a web page. What is inside it stays until the graph is ready,
 * or if it cannot be shown.
 */
import { hasWebGL2 } from './render/webgl.js';
import type { ControlsCorner, Explorer, ExplorerOptions, OpenResult } from './types.js';

const DEFAULT_TAG = 'dot-explorer';
/** `controls="off"` hides the buttons to move and zoom. */
const CONTROLS_OFF = 'off';
/** Where the reader last put those buttons, for every graph of the site. */
const CORNER_KEY = 'dot-explorer-controls';
const CORNERS: readonly string[] = ['bottom-right', 'bottom-left', 'top-left', 'top-right'] satisfies ControlsCorner[];
/** Start this far before the element scrolls into view. */
const LOAD_MARGIN = '200px';
const STYLES = `
:host { display: block; position: relative; height: 500px; }
:host([hidden]) { display: none; }
#viewer { position: absolute; inset: 0; visibility: hidden; }
#status { font: 14px sans-serif; }
#status:empty { display: none; }
.ready #viewer { visibility: visible; }
.ready :is(slot, #status) { display: none; }
`;

export type ExplorerProblem = 'no-src' | 'no-webgl' | 'download' | 'needs-layout' | 'failed';

/** Never text from the file, so a site can send these to its logs. */
export interface ReadyDetail {
  nodes: number;
  edges: number;
}
export interface ErrorDetail {
  reason: ExplorerProblem;
  /** The place of a syntax error. */
  line?: number;
  column?: number;
}

const MESSAGES: Record<ExplorerProblem, string> = {
  'no-src': 'No graph was given.',
  'no-webgl': 'This graph cannot be drawn because WebGL2 is not available in this browser.',
  download: 'The graph could not be downloaded.',
  'needs-layout': 'This graph has no positions, so it cannot be shown.',
  failed: 'The graph could not be shown.',
};
const LOADING = 'Loading the graph…';

export interface DotExplorerOptions {
  /** Needed if your bundler does not follow `new Worker(new URL(…, import.meta.url))`, or in Vite's dev server. */
  createWorker?: ExplorerOptions['createWorker'];
  /** Default `dot-explorer`. */
  tag?: string;
}

/** Bundlers look for exactly this form, and build the worker from it. */
const bundledWorker = () => new Worker(new URL('./data/worker.js', import.meta.url), { type: 'module' });

/** Servers have no HTMLElement, but may still import this file. */
const Base = (globalThis.HTMLElement ?? class {}) as typeof HTMLElement;

/** Keeps keys used in the explorer from also working as shortcuts of the page, which cannot see its text box. */
function keepKeys(event: KeyboardEvent): void {
  const isTyping = event.composedPath()[0] instanceof HTMLInputElement && !event.ctrlKey && !event.metaKey;
  if (event.defaultPrevented || isTyping) event.stopPropagation();
}

function createParts(host: HTMLElement) {
  const shadow = host.attachShadow({ mode: 'open' });
  // Not a style element, because a strict content policy blocks those.
  const sheet = new CSSStyleSheet();
  sheet.replaceSync(STYLES);
  shadow.adoptedStyleSheets = [sheet];
  const viewer = document.createElement('div');
  viewer.id = 'viewer';
  const status = document.createElement('p');
  status.id = 'status';
  status.setAttribute('role', 'status');
  // The state is kept in here, because frameworks object to attributes they did not set on the element itself.
  const frame = document.createElement('div');
  frame.append(status, document.createElement('slot'), viewer);
  shadow.append(frame);
  shadow.addEventListener('keydown', (event) => keepKeys(event as KeyboardEvent));
  return { frame, viewer, status };
}

/** Undefined if there is none, or the browser keeps nothing for this site. */
function rememberedCorner(): ControlsCorner | undefined {
  try {
    const corner = localStorage.getItem(CORNER_KEY);
    return corner && CORNERS.includes(corner) ? (corner as ControlsCorner) : undefined;
  } catch {
    return undefined;
  }
}
function rememberCorner(corner: ControlsCorner): void {
  try {
    localStorage.setItem(CORNER_KEY, corner);
  } catch {
    // Blocked by the browser. The buttons are then back in their usual corner next time.
  }
}

/** Undefined if the server refused. There is no time limit, because a large file can take minutes on a slow line. */
async function download(src: string, signal: AbortSignal): Promise<ArrayBuffer | undefined> {
  try {
    const response = await fetch(src, { signal });
    return response.ok ? await response.arrayBuffer() : undefined;
  } catch {
    return undefined; // Offline, blocked or stopped. The caller reports it, unless it stopped it.
  }
}

export class DotExplorerElement extends Base {
  static readonly observedAttributes = ['src'];
  /** `defineDotExplorer` replaces this. */
  static createWorker: ExplorerOptions['createWorker'] = bundledWorker;

  #parts: ReturnType<typeof createParts> | undefined;
  #waiting: IntersectionObserver | undefined;
  #explorer: Explorer | undefined;
  /** The load in progress or on screen. Aborted when another replaces it, it fails, or the element is removed. */
  #load: AbortController | undefined;

  connectedCallback(): void {
    this.#parts ??= createParts(this);
    this.#waiting = new IntersectionObserver(
      (entries) => {
        if (!entries.some(({ isIntersecting }) => isIntersecting)) return;
        this.#stopWaiting();
        void this.#start();
      },
      { rootMargin: LOAD_MARGIN },
    );
    this.#waiting.observe(this);
  }

  disconnectedCallback(): void {
    this.#stopWaiting();
    this.#stop();
    this.#show(false, '');
  }

  attributeChangedCallback(_name: string, before: string | null, after: string | null): void {
    const hasStarted = this.isConnected && this.#parts && !this.#waiting;
    if (hasStarted && before !== after) void this.#start();
  }

  #stopWaiting(): void {
    this.#waiting?.disconnect();
    this.#waiting = undefined;
  }

  /** Ends the download, the worker and the graphics. */
  #stop(): void {
    this.#load?.abort();
    this.#load = undefined;
    this.#explorer?.dispose();
    this.#explorer = undefined;
  }

  /** Shows the graph, or the author's content below a message. */
  #show(isReady: boolean, message: string): void {
    this.#parts!.frame.classList.toggle('ready', isReady);
    this.#parts!.status.textContent = message;
  }

  #fail(detail: ErrorDetail): void {
    this.#stop();
    this.#show(false, MESSAGES[detail.reason]);
    this.dispatchEvent(new CustomEvent<ErrorDetail>('error', { detail }));
  }

  async #start(): Promise<void> {
    this.#stop();
    const src = this.getAttribute('src');
    if (!src) return this.#fail({ reason: 'no-src' });
    if (!hasWebGL2()) return this.#fail({ reason: 'no-webgl' });
    const load = new AbortController();
    this.#load = load;
    this.#show(false, LOADING);
    // After every wait: something else may have replaced or ended this load.
    const [bytes, viewer] = await Promise.all([download(src, load.signal), import('./index.js').catch(() => undefined)]);
    if (load.signal.aborted) return;
    if (!bytes || !viewer) return this.#fail({ reason: 'download' });
    this.#explorer = viewer.createExplorer(this.#parts!.viewer, {
      createWorker: (kind) => (this.constructor as typeof DotExplorerElement).createWorker(kind),
      clickToActivate: true,
      controls: this.getAttribute('controls') !== CONTROLS_OFF,
      controlsCorner: rememberedCorner(),
      onControlsMoved: rememberCorner,
      onError: () => {
        if (!load.signal.aborted) this.#fail({ reason: 'failed' });
      },
    });
    const result = await this.#explorer.open(bytes);
    if (!load.signal.aborted) this.#finish(result);
  }

  #finish(result: OpenResult): void {
    if (result.status === 'ready') {
      const { nodes, edges } = result;
      this.#show(true, '');
      this.dispatchEvent(new CustomEvent<ReadyDetail>('ready', { detail: { nodes, edges } }));
    } else if (result.status === 'needs-layout') {
      this.#fail({ reason: 'needs-layout' });
    } else if (result.status === 'error') {
      const { line, column } = result;
      this.#fail({ reason: 'failed', ...(line !== undefined && { line }), ...(column !== undefined && { column }) });
    }
  }
}

/** Registers the element. Safe to call twice, and does nothing on a server. */
export function defineDotExplorer({ createWorker, tag = DEFAULT_TAG }: DotExplorerOptions = {}): void {
  if (typeof customElements === 'undefined' || customElements.get(tag)) return;
  // A class can be registered only once, so each tag gets its own.
  customElements.define(
    tag,
    class extends DotExplorerElement {
      static override createWorker = createWorker ?? bundledWorker;
    },
  );
}

declare global {
  interface HTMLElementTagNameMap {
    'dot-explorer': DotExplorerElement;
  }
}
