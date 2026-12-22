import { vi } from 'vitest';

/** Replaces IntersectionObserver, which jsdom lacks. Tests say what has scrolled into view. */
export function fakeObservers() {
  const watched = new Map<Element, IntersectionObserverCallback>();
  class FakeObserver {
    #callback: IntersectionObserverCallback;
    #targets: Element[] = [];
    constructor(callback: IntersectionObserverCallback) {
      this.#callback = callback;
    }
    observe(target: Element): void {
      this.#targets.push(target);
      watched.set(target, this.#callback);
    }
    disconnect(): void {
      for (const target of this.#targets) watched.delete(target);
    }
  }
  vi.stubGlobal('IntersectionObserver', FakeObserver);
  return {
    show(target: Element, isIntersecting = true): void {
      watched.get(target)?.([{ isIntersecting } as IntersectionObserverEntry], {} as IntersectionObserver);
    },
  };
}
