// @vitest-environment jsdom
import { describe, it, expect, beforeAll, afterEach, vi } from 'vitest';
import { DotDiagramElement, defineDotDiagram } from './element.js';

/** Two nodes, and an edge with a bend that no engine would choose. */
const POSITIONED_DOT = 'digraph { a [pos="0,0"]; b [pos="100,0"]; a -> b [pos="e,73,0 27,0 40,30 60,30 63,5"] }';
/**
 * That edge as it is drawn when the engine keeps the file's route, which only nop2 does.
 * Output of dot-engine 2.21.3. If an upgrade changes it, render POSITIONED_DOT with nop2 again.
 */
const KEPT_ROUTE = 'M54,-18C67,-48 87,-48 90,-23';
const NO_POSITION_DOT = 'digraph { a [pos="0,0"]; a -> b }';

beforeAll(() => {
  // Force the headless estimate measurer even though jsdom defines `document`.
  process.env.GV_TEXT_MEASURER = 'estimate';
  process.env.GV_FONT_QUIET = '1';
});

afterEach(() => {
  document.body.replaceChildren();
});

/** Put a `<dot-diagram>` with this graph in the page, which starts its render. */
function connect(graph: string, engine?: string): HTMLElement {
  defineDotDiagram();
  const el = document.createElement('dot-diagram');
  el.setAttribute('graph', encodeURIComponent(graph));
  if (engine !== undefined) el.setAttribute('engine', engine);
  document.body.appendChild(el);
  return el;
}

describe('defineDotDiagram / <dot-diagram>', () => {
  it('registers <dot-diagram> and is idempotent', () => {
    defineDotDiagram();
    expect(customElements.get('dot-diagram')).toBe(DotDiagramElement);
    // the !get(tag) guard makes a repeat call a no-op (a constructor can only
    // be registered under one tag, so re-defining would otherwise throw)
    expect(() => defineDotDiagram()).not.toThrow();
  });

  it('renders a graph to inline SVG on connect', async () => {
    const el = connect('digraph { a -> b }');
    await vi.waitFor(() => expect(el.innerHTML).toContain('<svg'));
    expect(el.className).toBe('dot-diagram');
    expect(el.innerHTML).not.toContain('<?xml');
  });

  it('shows an error message on invalid DOT', async () => {
    const el = connect('nope {{{');
    await vi.waitFor(() => expect(el.className).toBe('dot-diagram-error'));
    expect(el.textContent).toBeTruthy();
    expect(el.getAttribute('role')).toBe('alert');
  });

  it('keeps the edge routes of the file with engine="nop2"', async () => {
    const el = connect(POSITIONED_DOT, 'nop2');
    await vi.waitFor(() => expect(el.innerHTML).toContain(KEPT_ROUTE));
    expect(el.className).toBe('dot-diagram');
  });

  it('says which node has no position with engine="nop2"', async () => {
    const el = connect(NO_POSITION_DOT, 'nop2');
    await vi.waitFor(() => expect(el.className).toBe('dot-diagram-error'));
    expect(el.textContent).toMatch(/^node b .*has no position/);
  });
});
