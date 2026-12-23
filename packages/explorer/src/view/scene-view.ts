import type { FocusedGraph } from '../data/focus.js';
import { centreOn, fitView, panBy, type Point, type Size, toScreen, type View, zoomAt, zoomRange } from '../logic/camera.js';
import { type Marks, NO_MARKS, rankNodes } from '../logic/marks.js';
import type { Item, PickSource } from '../logic/pick.js';
import type { Renderer } from '../render/renderer.js';
import { createExact, type ExactParts } from './exact.js';
import { createGlide, type Glide, prefersSteps } from './glide.js';
import { attachInput } from './input.js';
import { attachKeys } from './keys.js';
import { createDotLayout, createFileLayout, createMovingLayouts, type Layout } from './layout.js';
import { createTransition, type Transition } from './transition.js';

/** Where the camera goes with a new focus: to the whole graph if that is what is shown now, or to the node. */
export type Aim = 'keep' | 'middle';

export interface SceneView {
  /** Settles when the graph is first drawn, or cannot be. */
  readonly ready: Promise<void>;
  setMarks(marks: Marks): void;
  /** Moves a node to the middle, zoomed in enough to read labels. Returns where it now is on the stage. */
  centre(node: number): Point;
  /** Moves the graph by this many pixels, also while it is on its way somewhere. */
  pan(dx: number, dy: number): void;
  /** Glides to the graph around a node. Returns where that node will be on the stage. */
  focus(focused: FocusedGraph, aim: Aim): Point;
  /** Shows the graph as in the file again, all of it. */
  unfocus(): void;
  /** The point of the scene in the middle of the stage. */
  middle(): Point;
  /** For moving the graph while something is held. */
  readonly glide: Glide;
  /** Shows the whole graph. */
  fit(): void;
  destroy(): void;
}

const sizeOf = (element: HTMLElement): Size => ({ width: element.clientWidth, height: element.clientHeight });

/** Draws at most once per frame, however often it is asked. */
function createFrame(draw: (now: number) => void) {
  let pending: number | undefined;
  return {
    request() {
      pending ??= requestAnimationFrame((now) => {
        pending = undefined;
        draw(now);
      });
    },
    cancel() {
      if (pending !== undefined) cancelAnimationFrame(pending);
      pending = undefined;
    },
  };
}

export interface SceneParts {
  stage: HTMLElement;
  renderer: Renderer;
  source: PickSource;
  client: ExactParts['client'];
  /** The user clicked an item, or empty space, at this point of the stage. */
  onPick(item: Item | undefined, point: Point): void;
  /** The user pressed the key for the focus. */
  onToggleFocus(): void;
}

type Look = Pick<SceneParts, 'stage' | 'renderer' | 'source' | 'client'>;

/** Keeps what is shown, and from where, on the screen. */
function createLook({ stage, renderer, source, client }: Look) {
  const { frame: { unit } } = source.scene.geometry;
  const exact = createExact({ source, client, onArrived: () => frame.request() });
  const file = createFileLayout(source, exact);
  let layout = file;
  let { bounds } = file.scene.geometry;
  let size = sizeOf(stage);
  let fitted = fitView(bounds, unit, size);
  let view = fitted;
  let marks = NO_MARKS;
  let ranks = rankNodes(file.scene, NO_MARKS);
  let transition: Transition | undefined;

  const use = (next: Layout) => {
    layout = next;
    const shown = layout.marksOf(marks);
    ranks = rankNodes(layout.scene, shown);
    renderer.setScene(layout.scene, shown);
  };
  const advance = (now: number) => {
    const next = transition!.at(now);
    view = next.view ?? view;
    if (next.isDone) transition = undefined;
    use(next.layout);
  };
  const frame = createFrame((now) => {
    if (transition) advance(now);
    const drawing = layout.drawingOf(view, size);
    renderer.setView(view, drawing);
    renderer.setLabels(layout.labelsOf(view, size, { ranks, isDrawn: drawing !== undefined }));
    if (transition) frame.request();
  });
  const isFitted = () => (transition ? transition.target : view) === fitted;
  const refit = (next = bounds) => {
    bounds = next;
    fitted = fitView(bounds, unit, size);
  };
  const look = {
    exact,
    frame,
    view: () => view,
    size: () => size,
    fitted: () => fitted,
    pick: (point: Point) => layout.pick(view, size, point),
    /** Takes the camera from a transition, whose dots still go on. */
    moveTo(next: View) {
      if (transition) transition.target = undefined;
      view = next;
      frame.request();
    },
    /** Where the camera is, or is going, if it is going somewhere. */
    panGoal(dx: number, dy: number) {
      if (transition?.target) transition.target = panBy(transition.target, dx, dy);
      else look.moveTo(panBy(view, dx, dy));
    },
    fit() {
      if (transition) transition.target = fitted;
      else look.moveTo(fitted);
    },
    resize() {
      const wasFitted = isFitted();
      size = sizeOf(stage);
      refit();
      if (wasFitted) look.fit();
      frame.request();
    },
    setMarks(next: Marks) {
      marks = next;
      const shown = layout.marksOf(marks);
      ranks = rankNodes(layout.scene, shown);
      renderer.setMarks(shown);
      frame.request();
    },
    showFile() {
      transition = undefined;
      use(file);
      refit(file.scene.geometry.bounds);
      look.moveTo(fitted);
    },
    focus(focused: FocusedGraph, aim: Aim): Point {
      const wasFitted = isFitted();
      const { origin } = focused;
      const after = createDotLayout(source.scene, focused, exact.steps);
      const during = createMovingLayouts(source.scene, focused, exact.steps, after);
      // The same picture as now, but with the node that gets the focus at 0,0.
      const from = { ...view, cx: view.cx - origin.x, cy: view.cy - origin.y };
      refit(focused.bounds);
      const kept = wasFitted ? fitted : from;
      const to = aim === 'middle' ? centreOn(from, { x: 0, y: 0 }, 1 / unit, zoomRange(fitted)) : kept;
      transition = undefined;
      if (prefersSteps()) {
        use(after);
        look.moveTo(to);
      } else {
        transition = createTransition({ during, after, from, to });
        // Marks and clicks must not use the old layout with the new view.
        view = from;
        use(during(0));
        frame.request();
      }
      return toScreen(to, size, { x: 0, y: 0 });
    },
  };
  return look;
}

/** Shows one graph and lets the user look around it. */
export function showScene({ onPick, onToggleFocus, ...parts }: SceneParts): SceneView {
  const { stage, renderer, source: { scene } } = parts;
  const { frame: { unit } } = scene.geometry;
  const look = createLook(parts);
  const { exact, frame, moveTo } = look;

  let stop = () => {};
  const pan = (dx: number, dy: number) => moveTo(panBy(look.view(), dx, dy));
  const zoom = (cursor: Point, factor: number) =>
    moveTo(zoomAt(look.view(), look.size(), { cursor, factor, range: zoomRange(look.fitted()) }));
  const glide = createGlide({
    pan,
    zoom: (factor) => zoom({ x: look.size().width / 2, y: look.size().height / 2 }, factor),
  });
  const fit = () => {
    glide.stop();
    look.fit();
  };
  const start = () => {
    const detachKeys = attachKeys(stage, { glide, fit, toggleFocus: onToggleFocus });
    const detach = attachInput(stage, { pan, zoom, click: (point) => onPick(look.pick(point), point) });
    const observer = new ResizeObserver(look.resize);
    observer.observe(stage);
    stop = () => {
      glide.stop();
      detach();
      detachKeys();
      observer.disconnect();
    };
    frame.request();
  };
  let destroyed = false;
  const mount = async () => {
    const [view, size] = [look.view(), look.size()];
    await exact.prepare(view, size);
    if (destroyed) return;
    await renderer.mount(stage, scene, view, exact.drawingOf(view, size));
    if (!destroyed) start();
  };
  return {
    ready: mount(),
    centre(node) {
      const point = { x: scene.positions[node * 2]!, y: scene.positions[node * 2 + 1]! };
      moveTo(centreOn(look.view(), point, 1 / unit, zoomRange(look.fitted())));
      return { x: look.size().width / 2, y: look.size().height / 2 };
    },
    pan: look.panGoal,
    focus(focused, aim) {
      glide.stop();
      return look.focus(focused, aim);
    },
    unfocus() {
      glide.stop();
      look.showFile();
    },
    middle: () => ({ x: look.view().cx, y: look.view().cy }),
    glide,
    fit,
    setMarks: look.setMarks,
    destroy() {
      destroyed = true;
      stop();
      frame.cancel();
      renderer.destroy();
    },
  };
}
