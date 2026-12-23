import { vi } from 'vitest';

export interface DrawnText {
  text: string;
  x: number;
  y: number;
}

/**
 * Gives jsdom a 2D canvas that records what is drawn, and a ResizeObserver that tests fire by hand.
 * Undo both with `vi.unstubAllGlobals()` and `vi.restoreAllMocks()`.
 */
export function stubCanvas(characterWidth = 6) {
  const drawn: DrawnText[] = [];
  const context = {
    setTransform: vi.fn(),
    clearRect: vi.fn(() => {
      drawn.length = 0;
    }),
    fillText: vi.fn((text: string, x: number, y: number) => {
      drawn.push({ text, x, y });
    }),
    strokeText: vi.fn(),
    measureText: (text: string) => ({ width: text.length * characterWidth }),
  };
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(context as never);

  const observers = new Set<() => void>();
  vi.stubGlobal(
    'ResizeObserver',
    class {
      constructor(private readonly callback: () => void) {}
      observe() {
        observers.add(this.callback);
      }
      disconnect() {
        observers.delete(this.callback);
      }
    },
  );
  return { context, drawn, observers, resize: () => observers.forEach((callback) => callback()) };
}

/** jsdom has no layout, so sizes are set by hand. */
export function setSize(element: HTMLElement, width: number, height: number): void {
  Object.defineProperty(element, 'clientWidth', { value: width, configurable: true });
  Object.defineProperty(element, 'clientHeight', { value: height, configurable: true });
}
