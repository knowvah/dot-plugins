import { execFileSync } from 'node:child_process';
import { beforeEach, expect, it, vi } from 'vitest';
import { renderDotHtml, renderDotSvg, resolveConfig } from './render.js';

vi.mock('node:child_process', () => ({ execFileSync: vi.fn() }));

const child = vi.mocked(execFileSync);
const CONFIG = resolveConfig({ timeout: 1_000 });
const render = () => renderDotSvg('graph { a }', 'dot', CONFIG);

beforeEach(() => void child.mockReset());

it.each(['null', '{}', 'not JSON'])('reports a child that writes %s', (output) => {
  child.mockReturnValue(output);
  expect(render()).toEqual({
    error: expect.objectContaining({
      code: 'RENDER_ERROR',
      friendlyMessage: 'The DOT graph could not be rendered in the worker process.',
    }),
  });
});

it.each([
  [{ killed: true }, true],
  [{ code: 'ETIMEDOUT' }, true],
  [{ signal: 'SIGTERM' }, true],
  [{ code: 'ENOENT' }, false],
])('tells a timeout from another failure: %o', (failure, isTimeout) => {
  child.mockImplementation(() => {
    throw Object.assign(new Error('spawn failed'), failure);
  });
  const { error } = render();
  expect(error!.message).toBe('spawn failed');
  expect(error!.friendlyMessage.includes('exceeded the 1000ms timeout')).toBe(isTimeout);
});

it('keeps what an engine error says about itself', () => {
  const threw = {
    type: 'syntax', code: 'UNEXPECTED_TOKEN', message: 'details', friendlyMessage: 'readable',
    location: { line: 2, column: 3, offset: 9 }, expected: [';'],
  };
  child.mockReturnValue(JSON.stringify({ threw }));
  expect(render()).toEqual({ error: threw });
});

it('falls back to a general message if an error has none', () => {
  child.mockReturnValue(JSON.stringify({ threw: { message: '' } }));
  expect(render().error).toMatchObject({ code: 'RENDER_ERROR', friendlyMessage: 'The DOT graph could not be rendered.' });
  child.mockReturnValue(JSON.stringify({ threw: 'just text' }));
  expect(render().error).toMatchObject({ message: 'just text', friendlyMessage: 'just text' });
  child.mockReturnValue(JSON.stringify({ errors: [] }));
  expect(renderDotHtml('graph { a }', 'dot', CONFIG)).toContain('The DOT graph could not be rendered.');
});
