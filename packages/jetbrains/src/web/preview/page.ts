// SPDX-License-Identifier: MIT
/**
 * What the preview's page does, with the worker, the fetch and the timer passed in so tests can replace them.
 *
 * Kotlin sends `render` with an id; the page fetches that text from its own origin, draws it in a worker that it
 * can end, and shows the drawing or the error. Only the newest render is shown and reported.
 */
import type { FromPreview, ThemeColors, ToPreview } from '../protocol.js';
import type { RenderRequest, RenderResult } from './render-request.js';

/** The part of a `Worker` the page uses. It gets a `RenderRequest` and answers one `RenderResult`. */
export type RenderWorker = Pick<Worker, 'onmessage' | 'onerror' | 'postMessage' | 'terminate'>;

export interface PageParts {
  /** Where the drawing or the error goes. */
  stage: HTMLElement;
  /** Carries the theme's colours as CSS variables. */
  root: HTMLElement;
  post(message: FromPreview): void;
  /** Rejects if the text is no longer there. */
  fetchText(url: string): Promise<string>;
  createWorker(): RenderWorker;
  /** Answers the function that stops the timer. */
  startTimer(run: () => void, ms: number): () => void;
}

type Render = Extract<ToPreview, { type: 'render' }>;

/** A finished render: the drawing, or the sentence to show in its place. */
type Outcome = { svg: string } | { error: string; timedOut?: true };

const FAILED = 'Failed to render graph.';

const THEME_VARIABLES: Record<keyof ThemeColors, string> = {
  foreground: '--dot-foreground',
  background: '--dot-background',
  error: '--dot-error',
  errorBackground: '--dot-error-background',
  errorBorder: '--dot-error-border',
  fontFamily: '--dot-font-family',
};

/** As `toPreview` in `packages/vscode/src/render-service.ts`. */
function toOutcome({ svg, error }: RenderResult): Outcome {
  if (svg !== undefined) return { svg };
  const place = error?.location ? ` (line ${error.location.line}, column ${error.location.column})` : '';
  return { error: `${error?.friendlyMessage ?? FAILED}${place}` };
}

function show(stage: HTMLElement, outcome: Outcome): void {
  if ('svg' in outcome) {
    // Markup from the engine, and safe only under the page's content policy: no script in it can run.
    stage.innerHTML = outcome.svg;
    return;
  }
  const box = stage.ownerDocument.createElement('div');
  box.className = 'error';
  box.setAttribute('role', 'alert');
  box.textContent = outcome.error;
  stage.replaceChildren(box);
}

function applyTheme(root: HTMLElement, colors: ThemeColors): void {
  for (const [name, variable] of Object.entries(THEME_VARIABLES)) {
    root.style.setProperty(variable, colors[name as keyof ThemeColors]);
  }
}

/** Starts the page. Answers the function that takes Kotlin's messages. */
export function startPage(parts: PageParts): (message: ToPreview) => void {
  /** The render that is not on screen yet. Only the newest one ever is: a newer render takes its place. */
  let pending: number | undefined;
  /** Ends the worker and the timer of the render that is running. */
  let end: (() => void) | undefined;

  function finish(id: number, outcome: Outcome): void {
    if (id !== pending) return;
    pending = undefined;
    end?.();
    end = undefined;
    show(parts.stage, outcome);
    parts.post({ type: 'rendered', id, ok: 'svg' in outcome, timedOut: 'timedOut' in outcome });
  }

  function draw({ id, engine, useCurrentColor, timeoutMs }: Render, dot: string): void {
    const worker = parts.createWorker();
    const stopTimer = parts.startTimer(
      () => finish(id, { error: `Render timed out after ${timeoutMs} ms.`, timedOut: true }),
      timeoutMs,
    );
    end = () => {
      stopTimer();
      worker.terminate();
    };
    worker.onmessage = ({ data }: MessageEvent<RenderResult>) => finish(id, toOutcome(data));
    worker.onerror = ({ message }) => finish(id, { error: message });
    worker.postMessage({ dot, engine, useCurrentColor } satisfies RenderRequest);
  }

  async function render(request: Render): Promise<void> {
    end?.();
    end = undefined;
    pending = request.id;
    let dot: string;
    try {
      dot = await parts.fetchText(`/source?id=${request.id}`);
    } catch {
      // Kotlin keeps the newest text only: an older one is gone, and then a newer render is on its way.
      return finish(request.id, { error: FAILED });
    }
    if (request.id === pending) draw(request, dot);
  }

  return (message) => {
    if (message.type === 'theme') applyTheme(parts.root, message.colors);
    else void render(message);
  };
}
