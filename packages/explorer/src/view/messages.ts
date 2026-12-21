import type { LoadStep } from '../data/protocol.js';

export type OpenStep = 'starting' | LoadStep | 'drawing';

const STEP_NAMES: Record<OpenStep, string> = {
  starting: 'Starting',
  parsing: 'Parsing',
  preparing: 'Preparing',
  drawing: 'Drawing',
};
const TICK_MS = 100;
const LAYOUT_COMMAND = 'sfdp -Tdot in.gv > out.gv';

const count = (value: number) => value.toLocaleString('en');

function missingText(nodes: number, positioned: number): string {
  const missing = nodes - positioned;
  if (nodes === 1) return 'The only node has no position';
  if (positioned === 0) return `None of the ${count(nodes)} nodes has a position`;
  return `${count(missing)} of the ${count(nodes)} nodes ${missing === 1 ? 'has' : 'have'} no position`;
}

export function needsLayoutText(nodes: number, positioned: number): string {
  return (
    `${missingText(nodes, positioned)}, so this graph cannot be shown yet.\n` +
    `Add positions with Graphviz, then open the new file:\n\n${LAYOUT_COMMAND}`
  );
}

export function errorText({ message, line, column }: { message: string; line?: number; column?: number }): string {
  return line === undefined ? message : `Line ${line}, column ${column}: ${message}`;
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
  box.append(text, elapsed);
  parent.append(box);

  let startedAt: number | undefined;
  let timer: ReturnType<typeof setInterval> | undefined;
  const tick = () => {
    elapsed.textContent = `… ${((performance.now() - startedAt!) / 1000).toFixed(1)} s`;
  };
  const show = (message: string) => {
    clearInterval(timer);
    startedAt = undefined;
    text.textContent = message;
    elapsed.textContent = '';
  };
  return {
    /** Counts from the first step until something else is shown. */
    progress(step: OpenStep) {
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
