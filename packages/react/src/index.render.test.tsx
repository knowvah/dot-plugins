// @vitest-environment jsdom
// The component with the real engine. The order of concurrent renders is tested
// in index.race.test.tsx, with a stand-in for the engine. No `act` here: the
// engine finishes at a moment the test does not control, so the test waits for
// the drawing instead.
import { describe, it, expect, vi, beforeAll, afterEach } from 'vitest';
import { createRoot, type Root } from 'react-dom/client';
import { DotDiagram } from './index.js';

/** Two nodes, and an edge with a bend that no engine would choose. */
const POSITIONED_DOT = 'digraph { a [pos="0,0"]; b [pos="100,0"]; a -> b [pos="e,73,0 27,0 40,30 60,30 63,5"] }';
/**
 * That edge as it is drawn when the engine keeps the file's route, which only nop2 does.
 * Output of dot-engine 2.21.3. If an upgrade changes it, render POSITIONED_DOT with nop2 again.
 */
const KEPT_ROUTE = 'M54,-18C67,-48 87,-48 90,-23';

let root: Root | undefined;
let host: HTMLElement | undefined;

beforeAll(() => {
  // Force the headless estimate measurer even though jsdom defines `document`.
  process.env.GV_TEXT_MEASURER = 'estimate';
  process.env.GV_FONT_QUIET = '1';
});

afterEach(() => {
  root?.unmount();
  host?.remove();
  root = undefined;
  host = undefined;
});

describe('DotDiagram (React) with the real engine', () => {
  it('keeps the edge routes of the file with engine="nop2"', async () => {
    const el = document.createElement('div');
    host = el;
    document.body.appendChild(el);
    root = createRoot(el);
    root.render(<DotDiagram dot={POSITIONED_DOT} engine="nop2" />);
    // This wait includes the first load of the engine, within waitFor's default
    // of 1 s. Give it a longer timeout if that ever runs out on a busy machine.
    await vi.waitFor(() => expect(el.innerHTML).toContain(KEPT_ROUTE));
    expect(el.querySelector('.dot-diagram svg')).not.toBeNull();
  });
});
