import type { ControlsCorner } from '../types.js';
import { element } from './elements.js';
import type { Glide, Motion } from './glide.js';

export interface ControlsHandlers {
  glide: Pick<Glide, 'press' | 'release'>;
  /** Show the whole graph. */
  fit(): void;
  /** Turn the focus on or off. */
  toggleFocus(): void;
  /** The user moved the controls. */
  onMoved(corner: ControlsCorner): void;
}

export interface Controls {
  /** Shows whether the focus is on. */
  setFocused(isOn: boolean): void;
  destroy(): void;
}

/** Clockwise, which is the order that clicking the handle goes through. */
export const CORNERS: readonly ControlsCorner[] = ['bottom-right', 'bottom-left', 'top-left', 'top-right'];
export const DEFAULT_CORNER: ControlsCorner = 'bottom-right';

const SVG = 'http://www.w3.org/2000/svg';
const BUTTON_SIZE = 32;
const HANDLE_HEIGHT = 16;
const EDGE = 8;
/** Three rows of buttons, the handle, and the frame around them. */
const HEIGHT = 3 * BUTTON_SIZE + HANDLE_HEIGHT + 2 * (4 + 1);
/** Where the stage is lower than this, the controls would leave no room for the panels, so they are hidden. */
const MIN_STAGE_HEIGHT = 260;
const HELD_COLOR = '#cfe0fa';
/** A hand is never quite still. A press of the handle that moves less than this is a click. */
const DRAG_SLOP = 4;

/** Row and column in the grid. */
const MOTIONS: readonly [motion: Motion, name: string, area: string, icon: string][] = [
  ['up', 'Move up', '2 / 2', 'M6 15l6-6 6 6'],
  ['left', 'Move left', '3 / 1', 'M15 6l-6 6 6 6'],
  ['right', 'Move right', '3 / 3', 'M9 6l6 6-6 6'],
  ['down', 'Move down', '4 / 2', 'M6 9l6 6 6-6'],
  ['in', 'Zoom in', '2 / 5', 'M12 5v14M5 12h14'],
  ['out', 'Zoom out', '4 / 5', 'M5 12h14'],
];
const FIT = { name: 'Show the whole graph', area: '3 / 2', icon: 'M4 9V4h5M15 4h5v5M20 15v5h-5M9 20H4v-5' };
const FOCUS = {
  name: 'Focus: keep detail around one node', area: '3 / 5',
  icon: 'M12 9a3 3 0 1 0 0 6a3 3 0 1 0 0-6M12 2v3M12 19v3M2 12h3M19 12h3',
};
const HANDLE = { area: '1 / 1 / 2 / -1', icon: 'M5 9h14M5 15h14' };

function createButton(name: string, area: string, icon: string): HTMLButtonElement {
  const button = element('button', '', {
    gridArea: area, display: 'grid', placeItems: 'center', padding: '0', border: '0', borderRadius: '6px',
    color: '#333', background: 'transparent', cursor: 'pointer', touchAction: 'none',
  });
  button.type = 'button';
  button.title = name;
  button.setAttribute('aria-label', name);
  const image = document.createElementNS(SVG, 'svg');
  for (const [key, value] of Object.entries({
    viewBox: '0 0 24 24', width: '18', height: '18', fill: 'none', stroke: 'currentColor',
    'stroke-width': '2', 'stroke-linecap': 'round', 'stroke-linejoin': 'round', 'aria-hidden': 'true',
  })) image.setAttribute(key, value);
  const path = document.createElementNS(SVG, 'path');
  path.setAttribute('d', icon);
  image.append(path);
  button.append(image);
  return button;
}

/** Works while it is held. A click without a pointer, as from a keyboard or a screen reader, makes one step. */
function attachMotion(button: HTMLButtonElement, motion: Motion, glide: ControlsHandlers['glide']): void {
  button.addEventListener('pointerdown', (event) => {
    if (event.button !== 0) return;
    button.setPointerCapture(event.pointerId);
    button.style.background = HELD_COLOR;
    glide.press(motion, event.shiftKey);
  });
  button.addEventListener('lostpointercapture', () => {
    button.style.background = 'transparent';
    glide.release(motion);
  });
  button.addEventListener('click', ({ detail, shiftKey }) => {
    if (detail !== 0) return;
    glide.press(motion, shiftKey);
    glide.release(motion);
  });
}

/** Drags the controls around in `root`. `drop` gets the corner nearest to where they were let go. */
function attachHandle(handle: HTMLElement, box: HTMLElement, root: HTMLElement, drop: (corner: ControlsCorner | 'next') => void): void {
  let grabbed: { x: number; y: number; left: number; top: number } | undefined;
  let hasMoved = false;
  handle.addEventListener('pointerdown', ({ button, pointerId, clientX: x, clientY: y }) => {
    if (button !== 0) return;
    handle.setPointerCapture(pointerId);
    grabbed = { x, y, left: box.offsetLeft, top: box.offsetTop };
    hasMoved = false;
  });
  handle.addEventListener('pointermove', ({ clientX, clientY }) => {
    if (!grabbed) return;
    const [dx, dy] = [clientX - grabbed.x, clientY - grabbed.y];
    if (!hasMoved && Math.hypot(dx, dy) < DRAG_SLOP) return;
    hasMoved = true;
    Object.assign(box.style, { left: `${grabbed.left + dx}px`, top: `${grabbed.top + dy}px`, right: '', bottom: '' });
  });
  handle.addEventListener('lostpointercapture', () => {
    grabbed = undefined;
    if (!hasMoved) return;
    const isBottom = box.offsetTop + box.offsetHeight / 2 > root.clientHeight / 2;
    const isRight = box.offsetLeft + box.offsetWidth / 2 > root.clientWidth / 2;
    drop(`${isBottom ? 'bottom' : 'top'}-${isRight ? 'right' : 'left'}`);
  });
  handle.addEventListener('click', () => {
    // The end of a drag is also a click.
    if (!hasMoved) drop('next');
    hasMoved = false;
  });
}

/** Tells the panels in `root` how much room to leave. `PANEL_STYLE` uses these. */
function reserve(root: HTMLElement, corner: ControlsCorner | undefined): void {
  for (const each of CORNERS) root.style.setProperty(`--${each}`, each === corner ? `${HEIGHT + EDGE}px` : '0px');
}

function createBox(): HTMLElement {
  const box = element('div', '', {
    position: 'absolute', display: 'grid', padding: '4px', gridTemplateColumns: `repeat(3, ${BUTTON_SIZE}px) 6px ${BUTTON_SIZE}px`,
    gridTemplateRows: `${HANDLE_HEIGHT}px repeat(3, ${BUTTON_SIZE}px)`, background: '#fff', border: '1px solid #bbb',
    borderRadius: '8px', touchAction: 'none', userSelect: 'none',
  });
  // A long press is how these are used by touch. The menu it opens would end it.
  box.addEventListener('contextmenu', (event) => event.preventDefault());
  box.setAttribute('role', 'group');
  box.setAttribute('aria-label', 'Move and zoom');
  return box;
}

/** Buttons over the graph that do what the keys do. They sit in a corner of `root`, which the user can change. */
export function createControls(root: HTMLElement, start: ControlsCorner, { glide, fit, toggleFocus, onMoved }: ControlsHandlers): Controls {
  const box = createBox();
  const handle = createButton('', HANDLE.area, HANDLE.icon);
  handle.style.cursor = 'grab';
  const whole = createButton(FIT.name, FIT.area, FIT.icon);
  whole.addEventListener('click', fit);
  const focus = createButton(FOCUS.name, FOCUS.area, FOCUS.icon);
  focus.addEventListener('click', toggleFocus);
  const setFocused = (isOn: boolean) => {
    focus.setAttribute('aria-pressed', String(isOn));
    focus.style.background = isOn ? HELD_COLOR : 'transparent';
  };
  setFocused(false);
  const motions = MOTIONS.map(([motion, name, area, icon]) => {
    const button = createButton(name, area, icon);
    attachMotion(button, motion, glide);
    return button;
  });
  box.append(handle, ...motions, whole, focus);
  let corner = start;

  const place = () => {
    const [vertical, horizontal] = corner.split('-') as ['top' | 'bottom', 'left' | 'right'];
    Object.assign(box.style, { left: '', right: '', top: '', bottom: '', [vertical]: `${EDGE}px`, [horizontal]: `${EDGE}px` });
    const text = `Move these controls to another corner. They are at the ${vertical} ${horizontal}.`;
    handle.setAttribute('aria-label', text);
    handle.title = 'Drag to another corner, or click for the next one';
    box.style.display = root.clientHeight < MIN_STAGE_HEIGHT ? 'none' : 'grid';
    reserve(root, box.style.display === 'none' ? undefined : corner);
  };
  attachHandle(handle, box, root, (next) => {
    corner = next === 'next' ? CORNERS[(CORNERS.indexOf(corner) + 1) % CORNERS.length]! : next;
    place();
    onMoved(corner);
  });
  root.append(box);
  const observer = new ResizeObserver(place);
  observer.observe(root);
  place();
  return {
    setFocused,
    destroy() {
      observer.disconnect();
      box.remove();
      reserve(root, undefined);
    },
  };
}
