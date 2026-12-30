import { describe, it, expect } from 'vitest';
import { handleRenderRequest } from './render-request.js';

const DOT = 'digraph { a -> b }';
/** Two nodes, and an edge with a bend that no engine would choose. */
const POSITIONED_DOT = 'digraph { a [pos="0,0"]; b [pos="100,0"]; a -> b [pos="e,73,0 27,0 40,30 60,30 63,5"] }';
/**
 * That edge as it is drawn when the engine keeps the file's route, which only nop2 does.
 * Output of dot-engine 2.21.3. If an upgrade changes it, render POSITIONED_DOT with nop2 again.
 */
const KEPT_ROUTE = 'M54,-18C67,-48 87,-48 90,-23';

describe('handleRenderRequest (render worker core)', () => {
  it('renders valid DOT to inline SVG', () => {
    const result = handleRenderRequest({ dot: DOT, engine: 'dot' });
    expect(result.error).toBeUndefined();
    expect(result.svg).toContain('<svg');
    expect(result.svg).not.toContain('<?xml');
  });

  it('keeps native black unless currentColor is requested', () => {
    const native = handleRenderRequest({ dot: DOT, engine: 'dot' });
    const themed = handleRenderRequest({
      dot: DOT,
      engine: 'dot',
      useCurrentColor: true,
    });
    expect(native.svg).toContain('stroke="black"');
    expect(themed.svg).toContain('currentColor');
    expect(themed.svg).not.toContain('stroke="black"');
  });

  it('returns invalid DOT as an error with its location', () => {
    const result = handleRenderRequest({ dot: 'digraph {\n a ->\n', engine: 'dot' });
    expect(result.svg).toBeUndefined();
    expect(result.error?.friendlyMessage).toBeTruthy();
    expect(result.error?.location).toMatchObject({ line: expect.any(Number) });
  });

  it('returns an unregistered engine as an error instead of throwing', () => {
    // dot-engine 2.x throws a TypeError for this; the worker must answer,
    // not die (the host would only see a generic worker error).
    const result = handleRenderRequest({ dot: DOT, engine: 'foo' });
    expect(result.svg).toBeUndefined();
    expect(result.error?.friendlyMessage).toContain(
      'The argument "engine" is invalid',
    );
  });

  it('returns an unsupported Graphviz feature as an error', () => {
    const result = handleRenderRequest({
      dot: 'graph { overlap=prism; label_scheme=1; a -- "|edgelabel|1" -- b }',
      engine: 'sfdp',
    });
    expect(result.svg).toBeUndefined();
    expect(result.error?.code).toBe('UNSUPPORTED_FEATURE');
  });

  it('keeps the edge routes of the file with nop2', () => {
    const result = handleRenderRequest({ dot: POSITIONED_DOT, engine: 'nop2' });
    expect(result.error).toBeUndefined();
    expect(result.svg).toContain(KEPT_ROUTE);
  });

  it('says which node has no position with a nop engine', () => {
    const result = handleRenderRequest({ dot: 'digraph { a [pos="0,0"]; a -> b }', engine: 'nop' });
    expect(result.svg).toBeUndefined();
    // The preview shows only this text.
    expect(result.error?.friendlyMessage).toMatch(/^node b .*has no position/);
  });

  it('produces a structured-clone-safe result for postMessage', () => {
    const result = handleRenderRequest({ dot: DOT, engine: 'foo' });
    expect(structuredClone(result)).toEqual(result);
  });
});
