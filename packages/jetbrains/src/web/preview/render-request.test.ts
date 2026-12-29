import { describe, expect, it } from 'vitest';
import { handleRenderRequest } from './render-request.js';

const DOT = 'digraph { a -> b }';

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
});
