// @vitest-environment jsdom
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { activateOnFocus } from '../src/view/activation.js';

let root: HTMLElement;
let stage: HTMLElement;
let panel: HTMLElement;
let outside: HTMLElement;
let detach: () => void;
const reached = vi.fn();
const TYPES = ['wheel', 'pointerdown', 'pointermove', 'pointerup'];

beforeEach(() => {
  root = document.createElement('div');
  stage = document.createElement('div');
  panel = document.createElement('div');
  outside = document.createElement('div');
  for (const element of [stage, panel, outside]) element.tabIndex = 0;
  root.append(stage, panel);
  document.body.append(root, outside);
  for (const type of TYPES) stage.addEventListener(type, () => reached(type));
  detach = activateOnFocus(root, stage);
});
afterEach(() => {
  detach();
  document.body.replaceChildren();
  reached.mockClear();
});

const pointer = (type: string, pointerType: string) =>
  stage.dispatchEvent(new PointerEvent(type, { pointerType, bubbles: true, cancelable: true }));
const wheel = () => stage.dispatchEvent(new WheelEvent('wheel', { bubbles: true, cancelable: true }));
const touchMovesThePage = () => stage.style.touchAction === 'manipulation';

it('leaves the wheel and moving fingers to the page until something in the explorer has the focus', () => {
  wheel();
  pointer('pointermove', 'touch');
  expect(reached).not.toHaveBeenCalled();
  expect(touchMovesThePage()).toBe(true);
  stage.focus();
  wheel();
  pointer('pointermove', 'touch');
  expect(reached.mock.calls).toEqual([['wheel'], ['pointermove']]);
  expect(touchMovesThePage()).toBe(false);
});

it('always passes on taps and the mouse, which are how it gets the focus', () => {
  pointer('pointerdown', 'touch');
  pointer('pointerup', 'touch');
  pointer('pointermove', 'mouse');
  expect(reached.mock.calls).toEqual([['pointerdown'], ['pointerup'], ['pointermove']]);
});

it('stays active while the focus moves within the explorer, and stops when it leaves', () => {
  stage.focus();
  panel.focus();
  wheel();
  expect(reached).toHaveBeenCalledTimes(1);
  outside.focus();
  wheel();
  expect(reached).toHaveBeenCalledTimes(1);
  expect(touchMovesThePage()).toBe(true);
});

it('does nothing after being detached', () => {
  detach();
  wheel();
  expect(reached).toHaveBeenCalledTimes(1);
});
