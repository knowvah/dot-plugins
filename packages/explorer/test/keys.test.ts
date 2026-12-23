// @vitest-environment jsdom
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { attachKeys } from '../src/view/keys.js';

const glide = { press: vi.fn(), release: vi.fn() };
const [fit, toggleFocus] = [vi.fn(), vi.fn()];
let element: HTMLElement;
let detach: () => void;

beforeEach(() => {
  element = document.createElement('div');
  detach = attachKeys(element, { glide, fit, toggleFocus });
});
afterEach(() => {
  detach();
  vi.clearAllMocks();
});

const send = (type: 'keydown' | 'keyup', key: string, init: KeyboardEventInit = {}) => {
  const event = new KeyboardEvent(type, { key, code: key, cancelable: true, ...init });
  element.dispatchEvent(event);
  return event;
};

it.each([
  ['ArrowLeft', 'left'], ['ArrowRight', 'right'], ['ArrowUp', 'up'], ['ArrowDown', 'down'],
  ['+', 'in'], ['=', 'in'], ['-', 'out'], ['_', 'out'],
])('moves while %s is down', (key, motion) => {
  expect(send('keydown', key).defaultPrevented).toBe(true);
  expect(glide.press.mock.calls).toEqual([[motion, false]]);
  expect(glide.release).not.toHaveBeenCalled();
  send('keyup', key);
  expect(glide.release.mock.calls).toEqual([[motion]]);
});

it('is fast with Shift', () => {
  send('keydown', 'ArrowUp', { shiftKey: true });
  expect(glide.press.mock.calls).toEqual([['up', true]]);
});

it('knows a key again if Shift changed its name while it was down', () => {
  send('keydown', '+', { code: 'Equal', shiftKey: true });
  send('keyup', '=', { code: 'Equal' });
  expect(glide.release.mock.calls).toEqual([['in']]);
});

it('lets go and shows everything with zero', () => {
  send('keydown', 'ArrowLeft');
  expect(send('keydown', '0').defaultPrevented).toBe(true);
  expect(glide.release.mock.calls).toEqual([['left']]);
  expect(fit).toHaveBeenCalledTimes(1);
});

it('lets go of its own keys, and nothing else, when the focus is lost', () => {
  element.dispatchEvent(new FocusEvent('blur'));
  expect(glide.release).not.toHaveBeenCalled();
  send('keydown', 'ArrowLeft');
  element.dispatchEvent(new FocusEvent('blur'));
  send('keyup', 'ArrowLeft');
  expect(glide.release.mock.calls).toEqual([['left']]);
});

it('leaves other keys and shortcuts alone, and lets go for a shortcut', () => {
  send('keydown', 'ArrowUp');
  expect(send('keydown', 'a').defaultPrevented).toBe(false);
  expect(glide.release).not.toHaveBeenCalled();
  expect(send('keydown', '+', { ctrlKey: true }).defaultPrevented).toBe(false);
  expect(send('keydown', '0', { metaKey: true }).defaultPrevented).toBe(false);
  expect(send('keydown', 'ArrowLeft', { altKey: true }).defaultPrevented).toBe(false);
  expect(glide.release.mock.calls).toEqual([['up']]);
  expect(glide.press).toHaveBeenCalledTimes(1);
  expect(fit).not.toHaveBeenCalled();
});

it('lets go and listens no more after being detached', () => {
  send('keydown', 'ArrowLeft');
  detach();
  expect(glide.release.mock.calls).toEqual([['left']]);
  send('keydown', 'ArrowRight');
  expect(glide.press).toHaveBeenCalledTimes(1);
});

it('turns the focus on or off with F, once for each press', () => {
  expect(send('keydown', 'f').defaultPrevented).toBe(true);
  send('keydown', 'f', { repeat: true });
  expect(toggleFocus).toHaveBeenCalledTimes(1);
  send('keydown', 'F', { shiftKey: true });
  expect(toggleFocus).toHaveBeenCalledTimes(2);
  // This is the search.
  expect(send('keydown', 'f', { ctrlKey: true }).defaultPrevented).toBe(false);
  expect(toggleFocus).toHaveBeenCalledTimes(2);
});
