// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { View } from '../src/logic/camera.js';
import { type Marks, NO_MARKS } from '../src/logic/marks.js';
import { keepSurface, type Surface, type SurfaceEvents, type SurfaceState } from '../src/render/surface.js';
import { assertWebGL2 } from '../src/render/webgl.js';
import { sceneOf } from './helpers/scenes.js';

const SCENE = sceneOf('graph { a }');
const OTHER = sceneOf('graph { b }');
const VIEW: View = { cx: 0, cy: 0, scale: 1 };
const MOVED: View = { cx: 0.3, cy: 0.2, scale: 50 };
const MARKS: Marks = { matches: Uint32Array.of(1, 2), selected: { kind: 'edge', index: 0 } };

/** Surfaces whose events the test fires by hand. */
function fakeSurfaces() {
  const all: {
    state: SurfaceState; events: SurfaceEvents; surface: Surface; draw(): void; fail(error: Error): void;
  }[] = [];
  const start = (state: SurfaceState, events: SurfaceEvents): Surface => {
    let draw!: () => void;
    let fail!: (error: Error) => void;
    const ready = new Promise<void>((resolve, reject) => ([draw, fail] = [resolve, reject]));
    // Like deck.gl, ending a surface can itself report a lost context.
    const surface = { ready, setView: vi.fn(), setScene: vi.fn(), setMarks: vi.fn(), destroy: vi.fn(() => events.onLost()) };
    all.push({ state, events, surface, draw, fail });
    return surface;
  };
  return { all, start };
}

async function mounted() {
  const { all, start } = fakeSurfaces();
  const onError = vi.fn();
  const keeper = keepSurface(start, onError);
  const ready = keeper.mount(SCENE, VIEW, false);
  all[0]!.draw();
  await ready;
  return { all, onError, keeper };
}

describe('a lost context', () => {
  it('is rebuilt once, with the current camera and marks', async () => {
    const { all, keeper, onError } = await mounted();
    keeper.setView(MOVED, true);
    expect(all[0]!.surface.setView).toHaveBeenCalledWith(MOVED, true);
    expect(all[0]!.state).toEqual({ scene: SCENE, view: VIEW, marks: NO_MARKS, marksOnly: false });
    keeper.setMarks(MARKS);
    expect(all[0]!.surface.setMarks).toHaveBeenCalledWith(MARKS);
    all[0]!.events.onLost();
    expect(all).toHaveLength(2);
    expect(all[1]!.state).toEqual({ scene: SCENE, view: MOVED, marks: MARKS, marksOnly: true });
    expect(all[0]!.surface.destroy).toHaveBeenCalledTimes(1);
    all[0]!.events.onLost();
    expect(all).toHaveLength(2);
    keeper.setView(VIEW, false);
    expect(all[1]!.surface.setView).toHaveBeenCalledWith(VIEW, false);
    expect(onError).not.toHaveBeenCalled();
  });

  it('is rebuilt with the graph that was shown last', async () => {
    const { all, keeper } = await mounted();
    keeper.setScene(OTHER, MARKS);
    expect(all[0]!.surface.setScene).toHaveBeenCalledWith(OTHER, MARKS);
    all[0]!.events.onLost();
    expect(all[1]!.state).toEqual({ scene: OTHER, view: VIEW, marks: MARKS, marksOnly: false });
  });

  it('can be rebuilt again after a second loss', async () => {
    const { all } = await mounted();
    all[0]!.events.onLost();
    all[1]!.draw();
    await all[1]!.surface.ready;
    all[1]!.events.onLost();
    expect(all).toHaveLength(3);
  });

  it('is not rebuilt after destroy', async () => {
    const { all, keeper, onError } = await mounted();
    keeper.destroy();
    all[0]!.events.onLost();
    keeper.setView(MOVED, true);
    expect(all).toHaveLength(1);
    expect(all[0]!.surface.setView).not.toHaveBeenCalled();
    expect(onError).not.toHaveBeenCalled();
  });
});

describe('a failed rebuild', () => {
  it('is reported once when the new surface fails', async () => {
    const { all, onError } = await mounted();
    all[0]!.events.onLost();
    const failure = new Error('No context left');
    all[1]!.fail(failure);
    await vi.waitFor(() => expect(onError).toHaveBeenCalledTimes(1));
    expect(onError).toHaveBeenCalledWith(failure);
    expect(all[1]!.surface.destroy).toHaveBeenCalledTimes(1);
    expect(all).toHaveLength(2);
  });

  it('is reported once when the context is lost again before drawing, instead of retrying forever', async () => {
    const { all, onError } = await mounted();
    all[0]!.events.onLost();
    all[1]!.events.onLost();
    all[1]!.events.onLost();
    expect(all).toHaveLength(2);
    expect(onError).toHaveBeenCalledTimes(1);
    expect(onError.mock.calls[0]![0].message).toMatch(/lost/);
  });

  it('is reported once when the new surface cannot be created', async () => {
    const { start, all } = fakeSurfaces();
    const onError = vi.fn();
    let calls = 0;
    const keeper = keepSurface((state, events) => {
      if (++calls > 1) throw new Error('Cannot create');
      return start(state, events);
    }, onError);
    const ready = keeper.mount(SCENE, VIEW, false);
    all[0]!.draw();
    await ready;
    all[0]!.events.onLost();
    expect(onError.mock.calls).toEqual([[new Error('Cannot create')]]);
  });
});

describe('mounting', () => {
  it('rejects if the first surface fails, without calling onError', async () => {
    const { all, start } = fakeSurfaces();
    const onError = vi.fn();
    const ready = keepSurface(start, onError).mount(SCENE, VIEW, false);
    all[0]!.fail(new Error('Bad driver'));
    await expect(ready).rejects.toThrow('Bad driver');
    expect(onError).not.toHaveBeenCalled();
  });

  it('settles if destroyed before the first draw', async () => {
    const { all, start } = fakeSurfaces();
    const keeper = keepSurface(start, vi.fn());
    const ready = keeper.mount(SCENE, VIEW, false);
    keeper.destroy();
    expect(await ready).toBeUndefined();
    expect(all[0]!.surface.destroy).toHaveBeenCalledTimes(1);
  });

  it('passes on a later drawing error', async () => {
    const { all, onError, keeper } = await mounted();
    all[0]!.events.onError(new Error('Shader failed'));
    expect(onError.mock.calls).toEqual([[new Error('Shader failed')]]);
    keeper.destroy();
    all[0]!.events.onError(new Error('Too late'));
    expect(onError).toHaveBeenCalledTimes(1);
  });
});

describe('WebGL2 check', () => {
  afterEach(() => void vi.restoreAllMocks());

  it('suggests the SVG preview when WebGL2 is missing', () => {
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null);
    expect(assertWebGL2).toThrow(/WebGL2.*SVG preview/);
  });

  it('gives back the context it tested with', () => {
    const loseContext = vi.fn();
    const context = { getExtension: () => ({ loseContext }) };
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(context as never);
    assertWebGL2();
    expect(loseContext).toHaveBeenCalledTimes(1);
  });
});
