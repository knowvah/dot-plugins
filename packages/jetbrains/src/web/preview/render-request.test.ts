import { describe, expect, it } from 'vitest';
import { handleRenderRequest } from './render-request.js';

const DOT = 'digraph { a -> b }';
/** Two nodes, and an edge with a bend that no engine would choose. */
const POSITIONED_DOT = 'digraph { a [pos="0,0"]; b [pos="100,0"]; a -> b [pos="e,73,0 27,0 40,30 60,30 63,5"] }';
/**
 * That edge as it is drawn when the engine keeps the file's route, which only nop2 does.
 * Output of dot-engine 2.21.3. If an upgrade changes it, render POSITIONED_DOT with nop2 again.
 */
const KEPT_ROUTE = 'M54,-18C67,-48 87,-48 90,-23';
const NO_POSITION_DOT = 'digraph { a [pos="0,0"]; a -> b }';

describe('handleRenderRequest', () => {
  it('renders valid DOT to inline SVG', () => {
    const result = handleRenderRequest({ dot: DOT, engine: 'dot', useCurrentColor: false });

    expect(result.error).toBeUndefined();
    expect(result.svg).toContain('<svg');
    expect(result.svg).not.toContain('<?xml');
  });

  it('keeps black unless the editor\'s colour is asked for', () => {
    const native = handleRenderRequest({ dot: DOT, engine: 'dot', useCurrentColor: false });
    const themed = handleRenderRequest({ dot: DOT, engine: 'dot', useCurrentColor: true });

    expect(native.svg).toContain('stroke="black"');
    expect(themed.svg).toContain('currentColor');
    expect(themed.svg).not.toContain('stroke="black"');
  });

  it('uses the engine it is given', () => {
    const dot = handleRenderRequest({ dot: DOT, engine: 'dot', useCurrentColor: false });
    const circo = handleRenderRequest({ dot: DOT, engine: 'circo', useCurrentColor: false });

    expect(circo.svg).toContain('<svg');
    expect(circo.svg).not.toBe(dot.svg);
  });

  it('answers invalid DOT with an error and where it is', () => {
    const result = handleRenderRequest({ dot: 'digraph {\n a ->\n', engine: 'dot', useCurrentColor: false });

    expect(result.svg).toBeUndefined();
    expect(result.error?.friendlyMessage).toBeTruthy();
    expect(result.error?.location).toMatchObject({ line: expect.any(Number), column: expect.any(Number) });
  });

  it('answers an unknown engine with an error, and does not throw', () => {
    const result = handleRenderRequest({ dot: DOT, engine: 'foo', useCurrentColor: false });

    expect(result.svg).toBeUndefined();
    expect(result.error?.friendlyMessage).toContain('The argument "engine" is invalid');
  });

  it('keeps the edge routes of the file with nop2', () => {
    const result = handleRenderRequest({ dot: POSITIONED_DOT, engine: 'nop2', useCurrentColor: false });

    expect(result.error).toBeUndefined();
    expect(result.svg).toContain(KEPT_ROUTE);
  });

  it('says which node has no position with a nop engine', () => {
    const result = handleRenderRequest({ dot: NO_POSITION_DOT, engine: 'nop', useCurrentColor: false });

    expect(result.svg).toBeUndefined();
    // The preview shows only this text.
    expect(result.error?.friendlyMessage).toMatch(/^node b .*has no position/);
  });
});
