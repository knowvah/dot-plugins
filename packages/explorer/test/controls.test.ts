// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { ControlsCorner } from '../src/types.js';
import { type Controls, createControls } from '../src/view/controls.js';
import { setSize, stubCanvas } from './helpers/fake-canvas.js';

const ROOT = { width: 1000, height: 800 };
const BOX = { width: 150, height: 130 };
const glide = { press: vi.fn(), release: vi.fn() };
const [fit, toggleFocus, onMoved] = [vi.fn(), vi.fn(), vi.fn()];
let canvas: ReturnType<typeof stubCanvas>;
let root: HTMLElement;
let controls: Controls;

beforeEach(() => {
  canvas = stubCanvas();
  HTMLElement.prototype.setPointerCapture = vi.fn();
  show('bottom-right');
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  vi.clearAllMocks();
});

function show(corner: ControlsCorner) {
  root = document.createElement('div');
  setSize(root, ROOT.width, ROOT.height);
  controls = createControls(root, corner, { glide, fit, toggleFocus, onMoved });
}
const box = () => root.querySelector<HTMLElement>('[role="group"]')!;
const button = (name: string) => root.querySelector<HTMLElement>(`button[aria-label^="${name}"]`)!;
const handle = () => button('Move these controls');
const pointer = (target: HTMLElement, type: string, init: PointerEventInit = {}) =>
  target.dispatchEvent(new PointerEvent(type, { pointerId: 1, button: 0, ...init }));
/** Which edges the controls are at. */
const edges = () => ['top', 'bottom', 'left', 'right'].filter((edge) => box().style.getPropertyValue(edge) === '8px');
const reserved = () =>
  ['top-left', 'top-right', 'bottom-left', 'bottom-right'].filter((corner) => root.style.getPropertyValue(`--${corner}`) !== '0px');

/** jsdom has no layout, so say where the box ends up. */
function dragTo(left: number, top: number) {
  const target = handle();
  pointer(target, 'pointerdown', { clientX: 500, clientY: 500 });
  pointer(target, 'pointermove', { clientX: 400, clientY: 300 });
  const at = { offsetLeft: left, offsetTop: top, offsetWidth: BOX.width, offsetHeight: BOX.height };
  for (const [key, value] of Object.entries(at)) Object.defineProperty(box(), key, { value, configurable: true });
  pointer(target, 'lostpointercapture');
  target.dispatchEvent(new MouseEvent('click', { detail: 1 }));
}

describe('the buttons', () => {
  it.each([
    ['Move up', 'up'], ['Move down', 'down'], ['Move left', 'left'], ['Move right', 'right'],
    ['Zoom in', 'in'], ['Zoom out', 'out'],
  ])('%s works while it is held', (name, motion) => {
    pointer(button(name), 'pointerdown');
    expect(glide.press.mock.calls).toEqual([[motion, false]]);
    expect(glide.release).not.toHaveBeenCalled();
    pointer(button(name), 'lostpointercapture');
    // The click that ends a press adds nothing.
    button(name).dispatchEvent(new MouseEvent('click', { detail: 1 }));
    expect(glide.release.mock.calls).toEqual([[motion]]);
    expect(glide.press).toHaveBeenCalledTimes(1);
  });

  it('make one step from a keyboard or a screen reader', () => {
    button('Zoom in').dispatchEvent(new MouseEvent('click', { detail: 0, shiftKey: true }));
    expect(glide.press.mock.calls).toEqual([['in', true]]);
    expect(glide.release.mock.calls).toEqual([['in']]);
  });

  it('ignore other mouse buttons', () => {
    pointer(button('Move up'), 'pointerdown', { button: 2 });
    expect(glide.press).not.toHaveBeenCalled();
  });

  it('open no menu on a long press', () => {
    const event = new MouseEvent('contextmenu', { bubbles: true, cancelable: true });
    button('Move up').dispatchEvent(event);
    expect(event.defaultPrevented).toBe(true);
  });

  it('show the whole graph from the middle', () => {
    button('Show the whole graph').click();
    expect(fit).toHaveBeenCalledTimes(1);
  });
});

describe('the corner', () => {
  it.each([
    ['bottom-right', ['bottom', 'right']], ['bottom-left', ['bottom', 'left']],
    ['top-left', ['top', 'left']], ['top-right', ['top', 'right']],
  ] as const)('can start %s, and keeps the panels clear of it', (corner, expected) => {
    show(corner);
    expect(edges()).toEqual(expected);
    expect(reserved()).toEqual([corner]);
  });

  it('is the next one clockwise after a click on the handle, and says where that is', () => {
    const seen = [1, 2, 3, 4].map(() => {
      handle().click();
      return handle().getAttribute('aria-label')!.split('at the ')[1];
    });
    expect(seen).toEqual(['bottom left.', 'top left.', 'top right.', 'bottom right.']);
    expect(onMoved.mock.calls.flat()).toEqual(['bottom-left', 'top-left', 'top-right', 'bottom-right']);
  });

  it.each([
    [10, 600, 'bottom-left'], [10, 10, 'top-left'], [800, 10, 'top-right'], [800, 600, 'bottom-right'],
  ] as const)('is the nearest one when dropped at %d, %d', (left, top, corner) => {
    dragTo(left, top);
    expect(onMoved.mock.calls).toEqual([[corner]]);
    expect(edges()).toEqual(corner.split('-'));
  });

  it('follows the pointer on the way', () => {
    pointer(handle(), 'pointermove', { clientX: 5, clientY: 5 });
    expect(box().style.left).toBe('');
    pointer(handle(), 'pointerdown', { button: 2, clientX: 500, clientY: 500 });
    pointer(handle(), 'pointermove', { clientX: 540, clientY: 510 });
    expect(box().style.left).toBe('');
    pointer(handle(), 'pointerdown', { clientX: 500, clientY: 500 });
    pointer(handle(), 'pointermove', { clientX: 502, clientY: 501 });
    expect(box().style.left).toBe('');
    pointer(handle(), 'pointermove', { clientX: 540, clientY: 510 });
    expect([box().style.left, box().style.top]).toEqual(['40px', '10px']);
  });
});

it('hides where there is no room, and comes back', () => {
  setSize(root, 400, 200);
  canvas.resize();
  expect(box().style.display).toBe('none');
  expect(reserved()).toEqual([]);
  setSize(root, 400, 500);
  canvas.resize();
  expect(box().style.display).toBe('grid');
  expect(reserved()).toEqual(['bottom-right']);
});

it('leaves nothing behind', () => {
  controls.destroy();
  expect(root.children).toHaveLength(0);
  expect(reserved()).toEqual([]);
  expect(canvas.observers.size).toBe(0);
});

it('has a button for the focus, which shows whether it is on', () => {
  const focus = button('Focus');
  expect(focus.getAttribute('aria-pressed')).toBe('false');
  focus.click();
  expect(toggleFocus).toHaveBeenCalledTimes(1);
  controls.setFocused(true);
  expect(focus.getAttribute('aria-pressed')).toBe('true');
  controls.setFocused(false);
  expect(focus.getAttribute('aria-pressed')).toBe('false');
});
