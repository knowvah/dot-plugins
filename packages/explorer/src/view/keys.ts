import type { Glide, Motion } from './glide.js';

const MOTIONS: Record<string, Motion> = {
  ArrowLeft: 'left', ArrowRight: 'right', ArrowUp: 'up', ArrowDown: 'down',
  // Plus is on the same key as the equals sign, so it works without Shift too.
  '+': 'in', '=': 'in', '-': 'out', _: 'out',
};
const FIT_KEY = '0';
const FOCUS_KEY = 'f';

export interface KeyHandlers {
  glide: Pick<Glide, 'press' | 'release'>;
  /** Show the whole graph. */
  fit(): void;
  /** Turn the focus on or off. */
  toggleFocus(): void;
}

/** Moves the graph with the keys pressed in `element`. Returns a function that stops it. */
export function attachKeys(element: HTMLElement, { glide, fit, toggleFocus }: KeyHandlers): () => void {
  /** By place on the keyboard, because Shift can change the name of a key while it is down. */
  const down = new Map<string, Motion>();
  /** Only of these keys: a press of an on-screen button takes the focus from `element`, and must go on. */
  const letGo = () => {
    for (const motion of down.values()) glide.release(motion);
    down.clear();
  };
  const listeners = {
    keydown(event: KeyboardEvent) {
      // macOS does not say when a key goes up while Command is down.
      if (event.ctrlKey || event.metaKey || event.altKey) return letGo();
      const motion = MOTIONS[event.key];
      if (motion) {
        down.set(event.code, motion);
        glide.press(motion, event.shiftKey);
      } else if (event.key === FIT_KEY) {
        letGo();
        fit();
      } else if (event.key.toLowerCase() === FOCUS_KEY) {
        if (!event.repeat) toggleFocus();
      } else return;
      event.preventDefault();
    },
    keyup({ code }: KeyboardEvent) {
      const motion = down.get(code);
      down.delete(code);
      if (motion) glide.release(motion);
    },
    blur: letGo,
  };
  const controller = new AbortController();
  for (const [type, listener] of Object.entries(listeners)) {
    element.addEventListener(type, listener as EventListener, { signal: controller.signal });
  }
  return () => {
    controller.abort();
    letGo();
  };
}
