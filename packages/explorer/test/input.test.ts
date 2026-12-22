// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { attachInput } from '../src/view/input.js';

let element: HTMLElement;
let detach: () => void;
const handlers = { pan: vi.fn(), zoom: vi.fn(), click: vi.fn(), fit: vi.fn() };

beforeEach(() => {
  element = document.createElement('div');
  element.setPointerCapture = vi.fn();
  vi.spyOn(element, 'getBoundingClientRect').mockReturnValue(new DOMRect(100, 50, 800, 600));
  detach = attachInput(element, handlers);
});
afterEach(() => {
  detach();
  vi.clearAllMocks();
});

const pointer = (type: string, pointerId: number, clientX: number, clientY: number, button = 0) =>
  element.dispatchEvent(new PointerEvent(type, { pointerId, clientX, clientY, button, cancelable: true }));
const wheel = (init: WheelEventInit) => {
  const event = new WheelEvent('wheel', { clientX: 300, clientY: 150, cancelable: true, ...init });
  element.dispatchEvent(event);
  return event;
};
const press = (key: string, init: KeyboardEventInit = {}) => {
  const event = new KeyboardEvent('keydown', { key, cancelable: true, ...init });
  element.dispatchEvent(event);
  return event;
};

describe('dragging', () => {
  it('pans by each movement while a button is down', () => {
    pointer('pointermove', 1, 10, 10);
    pointer('pointerdown', 1, 200, 200);
    pointer('pointermove', 1, 210, 195);
    pointer('pointermove', 1, 215, 195);
    pointer('pointerup', 1, 215, 195);
    pointer('pointermove', 1, 300, 300);
    expect(handlers.pan.mock.calls).toEqual([[10, -5], [5, 0]]);
    expect(handlers.zoom).not.toHaveBeenCalled();
    expect(element.setPointerCapture).toHaveBeenCalledWith(1);
  });

  it('ignores other mouse buttons, and stops if the pointer is cancelled', () => {
    pointer('pointerdown', 1, 200, 200, 2);
    pointer('pointermove', 1, 210, 200);
    pointer('pointerdown', 1, 200, 200);
    pointer('pointercancel', 1, 200, 200);
    pointer('pointermove', 1, 210, 200);
    expect(handlers.pan).not.toHaveBeenCalled();
  });
});

describe('clicking', () => {
  it('reports where a press began, if it hardly moved, and does not pan', () => {
    pointer('pointerdown', 1, 200, 200);
    pointer('pointermove', 1, 202, 201);
    pointer('pointerup', 1, 202, 201);
    expect(handlers.click.mock.calls).toEqual([[{ x: 100, y: 150 }]]);
    expect(handlers.pan).not.toHaveBeenCalled();
  });

  it('is not a drag, even one that ends where it began', () => {
    pointer('pointerdown', 1, 200, 200);
    pointer('pointermove', 1, 220, 200);
    pointer('pointermove', 1, 200, 200);
    pointer('pointerup', 1, 200, 200);
    expect(handlers.click).not.toHaveBeenCalled();
    expect(handlers.pan.mock.calls).toEqual([[20, 0], [-20, 0]]);
  });

  it('is not a pinch, another button or a cancelled press', () => {
    pointer('pointerdown', 1, 200, 200);
    pointer('pointerdown', 2, 300, 200);
    pointer('pointerup', 2, 300, 200);
    pointer('pointerup', 1, 200, 200);
    pointer('pointerdown', 1, 200, 200, 2);
    pointer('pointerup', 1, 200, 200, 2);
    pointer('pointerdown', 1, 200, 200);
    pointer('pointercancel', 1, 200, 200);
    pointer('pointerup', 1, 200, 200);
    expect(handlers.click).not.toHaveBeenCalled();
  });
});

describe('zooming', () => {
  it('zooms about the cursor with the wheel, and stops the page scrolling', () => {
    expect(wheel({ deltaY: -100 }).defaultPrevented).toBe(true);
    const [cursor, factor] = handlers.zoom.mock.calls[0]!;
    expect(cursor).toEqual({ x: 200, y: 100 });
    expect(factor).toBeGreaterThan(1);
    wheel({ deltaY: 100 });
    expect(handlers.zoom.mock.calls[1]![1]).toBeCloseTo(1 / factor, 10);
  });

  it('treats lines as larger than pixels, and a trackpad pinch as faster', () => {
    wheel({ deltaY: -3 });
    wheel({ deltaY: -3, deltaMode: WheelEvent.DOM_DELTA_LINE });
    wheel({ deltaY: -3, ctrlKey: true });
    const [pixels, lines, pinch] = handlers.zoom.mock.calls.map(([, factor]) => factor);
    expect(lines).toBeGreaterThan(pixels);
    expect(pinch).toBeGreaterThan(pixels);
  });

  it('pinches with two fingers about the point between them, and follows it', () => {
    pointer('pointerdown', 1, 200, 200);
    pointer('pointerdown', 2, 300, 200);
    pointer('pointermove', 2, 400, 200);
    expect(handlers.zoom.mock.calls).toEqual([[{ x: 200, y: 150 }, 2]]);
    expect(handlers.pan.mock.calls).toEqual([[50, 0]]);
    pointer('pointerup', 2, 400, 200);
    pointer('pointermove', 1, 205, 200);
    expect(handlers.pan.mock.calls[1]).toEqual([5, 0]);
  });

  it('does not divide by zero when two fingers start at one point', () => {
    pointer('pointerdown', 1, 200, 200);
    pointer('pointerdown', 2, 200, 200);
    pointer('pointermove', 2, 210, 200);
    expect(handlers.zoom).not.toHaveBeenCalled();
    expect(handlers.pan).toHaveBeenCalledTimes(1);
  });
});

describe('the keyboard', () => {
  it('pans the view with the arrows', () => {
    for (const key of ['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown']) {
      expect(press(key).defaultPrevented).toBe(true);
    }
    const signs = handlers.pan.mock.calls.map(([dx, dy]) => [Math.sign(dx), Math.sign(dy)]);
    expect(signs).toEqual([[1, 0], [-1, 0], [0, 1], [0, -1]]);
  });

  it('zooms about the middle, and fits the graph', () => {
    press('+');
    press('=');
    press('-');
    press('0');
    expect(handlers.zoom.mock.calls.map(([cursor]) => cursor)).toEqual(Array(3).fill({ x: 400, y: 300 }));
    const factors = handlers.zoom.mock.calls.map(([, factor]) => factor);
    expect(factors[0]).toBeGreaterThan(1);
    expect(factors[1]).toBe(factors[0]);
    expect(factors[2]).toBeCloseTo(1 / factors[0], 10);
    expect(handlers.fit).toHaveBeenCalledTimes(1);
  });

  it('leaves other keys and browser shortcuts alone', () => {
    expect(press('a').defaultPrevented).toBe(false);
    expect(press('+', { ctrlKey: true }).defaultPrevented).toBe(false);
    expect(press('0', { metaKey: true }).defaultPrevented).toBe(false);
    expect(handlers.zoom).not.toHaveBeenCalled();
    expect(handlers.fit).not.toHaveBeenCalled();
  });
});

it('does nothing after being detached', () => {
  detach();
  pointer('pointerdown', 1, 0, 0);
  pointer('pointermove', 1, 9, 9);
  wheel({ deltaY: 5 });
  press('0');
  for (const handler of Object.values(handlers)) expect(handler).not.toHaveBeenCalled();
});
