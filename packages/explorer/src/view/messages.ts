import type { LoadStep } from '../data/protocol.js';

export type OpenStep = 'starting' | LoadStep | 'laying-out' | 'drawing';

const STEP_NAMES: Record<OpenStep, string> = {
  starting: 'Starting',
  parsing: 'Parsing',
  preparing: 'Preparing',
  'laying-out': 'Laying out',
  drawing: 'Drawing',
};
const TICK_MS = 100;

const count = (value: number) => value.toLocaleString('en');

function missingText(nodes: number, positioned: number): string {
  const missing = nodes - positioned;
  if (nodes === 1) return 'The only node has no position';
  if (positioned === 0) return `None of the ${count(nodes)} nodes has a position`;
  return `${count(missing)} of the ${count(nodes)} nodes ${missing === 1 ? 'has' : 'have'} no position`;
}

export function needsLayoutText(nodes: number, positioned: number): string {
  return `${missingText(nodes, positioned)}, so this graph cannot be shown. Lay it out first, then open the result.`;
}

export function errorText({ message, line, column }: { message: string; line?: number; column?: number }): string {
  return line === undefined ? message : `Line ${line}, column ${column}: ${message}`;
}

/** Tenths of a second matter only at first. A layout can take an hour. */
function elapsedText(ms: number): string {
  if (ms < 60_000) return `${(ms / 1000).toFixed(1)} s`;
  const total = Math.floor(ms / 1000);
  const [hours, minutes, seconds] = [Math.floor(total / 3600), Math.floor(total / 60) % 60, total % 60];
  const padded = (value: number) => String(value).padStart(2, '0');
  return hours > 0 ? `${hours} h ${padded(minutes)} min ${padded(seconds)} s` : `${minutes} min ${padded(seconds)} s`;
}

/** A box over the graph. It sets only `textContent`, so text from a file never becomes HTML. */
export function createMessages(parent: HTMLElement) {
  const box = document.createElement('div');
  box.setAttribute('role', 'status');
  Object.assign(box.style, {
    position: 'absolute', left: '50%', top: '50%', transform: 'translate(-50%, -50%)', maxWidth: '80%',
    maxHeight: '80%', overflow: 'auto', whiteSpace: 'pre-wrap', overflowWrap: 'anywhere', font: '14px sans-serif',
    color: '#222', background: 'rgba(255, 255, 255, 0.9)', userSelect: 'text',
  });
  const text = document.createElement('span');
  const elapsed = document.createElement('span');
  // A screen reader should announce each step, not each tick.
  elapsed.setAttribute('aria-hidden', 'true');
  const button = document.createElement('button');
  button.type = 'button';
  button.textContent = 'Cancel';
  Object.assign(button.style, { display: 'block', margin: '12px auto 0', font: 'inherit' });
  box.append(text, elapsed);
  parent.append(box);

  let startedAt: number | undefined;
  let timer: ReturnType<typeof setInterval> | undefined;
  const tick = () => {
    elapsed.textContent = `… ${elapsedText(performance.now() - startedAt!)}`;
  };
  const offerCancel = (onCancel?: () => void) => {
    button.onclick = onCancel ?? null;
    if (onCancel) box.append(button);
    else button.remove();
  };
  const show = (message: string) => {
    offerCancel();
    clearInterval(timer);
    startedAt = undefined;
    text.textContent = message;
    elapsed.textContent = '';
  };
  return {
    /** Counts from the first step until something else is shown. `onCancel` adds a button for this step only. */
    progress(step: OpenStep, onCancel?: () => void) {
      offerCancel(onCancel);
      if (startedAt === undefined) {
        startedAt = performance.now();
        timer = setInterval(tick, TICK_MS);
      }
      text.textContent = STEP_NAMES[step];
      tick();
    },
    show,
    clear: () => show(''),
    destroy() {
      clearInterval(timer);
      box.remove();
    },
  };
}
export type Messages = ReturnType<typeof createMessages>;
