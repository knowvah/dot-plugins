// What `layOut` answers when something other than the engine's own error is thrown. The engine is replaced here,
// so these cases have a file of their own.
import { afterEach, expect, it, vi } from 'vitest';

const parse = vi.fn();
const agseterrf = vi.fn((_: unknown) => 'the handler before');
vi.mock('@knowvah/dot-engine', () => ({
  parse,
  agseterrf,
  render: vi.fn(),
  encodeBytes: vi.fn(),
  isGvError: () => false,
}));

afterEach(() => vi.clearAllMocks());

const request = { source: new Uint8Array(1), engine: 'dot' };

it('passes on the message of an error that is not the engine\'s, such as a call stack that ran out', async () => {
  const { layOut } = await import('./layout-request.js');
  parse.mockImplementation(() => {
    throw new RangeError('Maximum call stack size exceeded');
  });

  expect(layOut(request)).toEqual({ error: 'Maximum call stack size exceeded' });
});

it('answers with the text of a thrown value that is no error at all', async () => {
  const { layOut } = await import('./layout-request.js');
  parse.mockImplementation(() => {
    throw 'out of luck';
  });

  expect(layOut(request)).toEqual({ error: 'out of luck' });
});

it("puts the engine's own message handler back, also after a failure", async () => {
  const { layOut } = await import('./layout-request.js');
  parse.mockImplementation(() => {
    throw new Error('no');
  });

  layOut(request);

  expect(agseterrf).toHaveBeenCalledTimes(2);
  expect(agseterrf.mock.calls[0]![0]).toBeTypeOf('function');
  expect(agseterrf.mock.calls[1]![0]).toBe('the handler before');
});
