const GRAPH_TOUCH = 'none';
const PAGE_TOUCH = 'manipulation';

/**
 * Leaves the wheel and touch scrolling to the page until something in `root` has the focus, which a click or a tap gives.
 * It stops those events on their way to `stage`, so the graph never sees them. Returns a function that ends this.
 */
export function activateOnFocus(root: HTMLElement, stage: HTMLElement): () => void {
  let active = false;
  const setActive = (next: boolean) => {
    active = next;
    stage.style.touchAction = active ? GRAPH_TOUCH : PAGE_TOUCH;
  };
  const listeners = {
    focusin: () => setActive(true),
    // Moving within the explorer gives `focusin` straight after this.
    focusout: () => setActive(false),
    wheel(event: WheelEvent) {
      if (!active) event.stopPropagation();
    },
    pointermove(event: PointerEvent) {
      const isOnGraph = stage.contains(event.target as Node);
      if (!active && isOnGraph && event.pointerType === 'touch') event.stopPropagation();
    },
  };
  const controller = new AbortController();
  for (const [type, listener] of Object.entries(listeners)) {
    root.addEventListener(type, listener as EventListener, { signal: controller.signal, capture: true, passive: true });
  }
  setActive(false);
  return () => controller.abort();
}
