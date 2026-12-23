// The thin layer that calls deck.gl. Anything with a decision in it belongs in a file that tests can reach.
import { Deck, OrthographicView } from '@deck.gl/core';
import type { Device } from '@luma.gl/core';
import type { SceneData } from '../data/extract.js';
import type { View } from '../logic/camera.js';
import type { Marks } from '../logic/marks.js';
import { DOT_RADIUS, MIN_NODE_RADIUS, SELECTED_GAP, SELECTED_RADIUS, SELECTED_WIDTH } from '../logic/sizes.js';
import { CurveLayer } from './curve-layer.js';
import { coloredCurves, coloredNodes, curveData, curvesOf, someNodes } from './draw-list.js';
import { createExactCanvas, type ExactCanvas } from './exact-canvas.js';
import { createLabelCanvas, type LabelCanvas } from './label-canvas.js';
import type { CreateRenderer } from './renderer.js';
import { NodeLayer } from './node-layer.js';
import { fillParent, MATCH, MATCH_COLOR, SELECTED_COLOR } from './style.js';
import { keepSurface, type StartSurface } from './surface.js';
import { assertWebGL2, releaseContext } from './webgl.js';

const viewState = ({ cx, cy, scale }: View) => ({
  target: [cx, cy, 0] as [number, number, number],
  zoom: Math.log2(scale),
  minZoom: -Infinity,
  maxZoom: Infinity,
});

/** Null until deck.gl has made its canvas. */
const contextOf = (deck: Deck<OrthographicView>) => deck.getCanvas()?.getContext('webgl2') ?? null;

/**
 * Ends deck.gl and frees what `finalize` leaves behind. luma.gl listens for changes of screen
 * density until its canvas context is destroyed, and that listener keeps the whole scene in memory.
 */
function release(deck: Deck<OrthographicView>, device: Device): void {
  const context = contextOf(deck);
  deck.finalize();
  device.canvasContext?.destroy();
  if (context) releaseContext(context);
}

/** Layers belong to one WebGL context, so each surface needs its own. */
function createLayers(scene: SceneData, visible: boolean) {
  const { frame: { unit } } = scene.geometry;
  return [
    new CurveLayer({ id: 'edges', data: coloredCurves(scene), width: unit, fades: true, visible }),
    new NodeLayer({
      id: 'nodes', data: coloredNodes(scene), lineWidth: unit, minRadius: MIN_NODE_RADIUS, dotRadius: DOT_RADIUS, visible,
    }),
  ];
}

/** Drawn over the graph. Nothing is added when nothing stands out. */
function createMarkLayers(scene: SceneData, { matches, selected }: Marks) {
  return [
    selected?.kind === 'edge' && new CurveLayer({
      id: 'selected-edge',
      data: curveData(curvesOf(scene, selected.index)),
      getColor: SELECTED_COLOR,
      minWidth: SELECTED_WIDTH,
    }),
    matches.length > 0 && new NodeLayer({
      id: 'matches',
      data: someNodes(scene, matches),
      getLineColor: MATCH_COLOR,
      ...MATCH,
    }),
    selected?.kind === 'node' && new NodeLayer({
      id: 'selected-node',
      data: someNodes(scene, [selected.index]),
      getLineColor: SELECTED_COLOR,
      gap: SELECTED_GAP,
      minRadius: SELECTED_RADIUS,
      minLineWidth: SELECTED_WIDTH,
    }),
  ];
}

function deckSurface(parent: HTMLDivElement): StartSurface {
  return ({ scene, view, marks, marksOnly }, { onLost, onError }) => {
    let layers = createLayers(scene, !marksOnly);
    const shown = { scene, marks, marksOnly };
    const allLayers = () => [
      ...layers.map((layer) => layer.clone({ visible: !shown.marksOnly })),
      ...createMarkLayers(shown.scene, shown.marks),
    ];
    let failStart: (error: Error) => void;
    let hasDrawn = false;
    let deck!: Deck<OrthographicView>;
    let device: Device | undefined;
    let isLoaded = false;
    let isEnded = false;
    const ready = new Promise<void>((resolve, reject) => {
      failStart = reject;
      deck = new Deck({
        parent,
        controller: false,
        // The parent decides: a browser allows only what an element and those around it all allow.
        touchAction: 'manipulation',
        layers: allLayers(),
        views: new OrthographicView({ flipY: false }),
        viewState: viewState(view),
        getCursor: () => 'inherit',
        onDeviceInitialized: (created) => void (device = created),
        onLoad: () => {
          isLoaded = true;
          if (isEnded) return release(deck, device!);
          deck.getCanvas()!.addEventListener('webglcontextlost', onLost, { once: true });
        },
        onAfterRender: () => {
          hasDrawn = true;
          resolve();
        },
        onError: (error) => {
          // deck.gl reports a lost context here too, but `onLost` deals with that.
          if (contextOf(deck)?.isContextLost()) return;
          if (hasDrawn) onError(error);
          else failStart(error);
        },
      });
    });
    return {
      ready,
      setView(next, onlyMarks) {
        const hasChanged = onlyMarks !== shown.marksOnly;
        shown.marksOnly = onlyMarks;
        deck.setProps({ viewState: viewState(next), ...(hasChanged && { layers: allLayers() }) });
        // Draw now rather than on deck.gl's next frame, so nodes and labels move together.
        deck.redraw('view changed');
      },
      setScene(...next) {
        [shown.scene, shown.marks] = next;
        layers = createLayers(shown.scene, !shown.marksOnly);
        deck.setProps({ layers: allLayers() });
      },
      setMarks(next) {
        shown.marks = next;
        deck.setProps({ layers: allLayers() });
      },
      destroy() {
        isEnded = true;
        // While deck.gl is still starting there is nothing to free yet, so `onLoad` does it.
        if (isLoaded) release(deck, device!);
        parent.replaceChildren();
      },
    };
  };
}

export const createDeckRenderer: CreateRenderer = (onError) => {
  const graph = document.createElement('div');
  fillParent(graph);
  let surface: ReturnType<typeof keepSurface> | undefined;
  let exactCanvas: ExactCanvas | undefined;
  let labelCanvas: LabelCanvas | undefined;
  return {
    async mount(container, scene, view, drawing) {
      assertWebGL2();
      // Under the graph, so that what is marked on the graph lies over the drawing.
      exactCanvas = createExactCanvas(container, scene.geometry);
      exactCanvas.draw(view, drawing);
      container.append(graph);
      labelCanvas = createLabelCanvas(container);
      surface = keepSurface(deckSurface(graph), onError);
      await surface.mount(scene, view, drawing !== undefined);
    },
    setView(view, drawing) {
      exactCanvas?.draw(view, drawing);
      surface?.setView(view, drawing !== undefined);
    },
    setScene(scene, marks) {
      exactCanvas?.setBackdrop(scene.geometry.backdrop);
      surface?.setScene(scene, marks);
    },
    setMarks: (marks) => surface?.setMarks(marks),
    setLabels: (labels) => labelCanvas?.setLabels(labels),
    destroy() {
      surface?.destroy();
      exactCanvas?.destroy();
      labelCanvas?.destroy();
      graph.remove();
    },
  };
};
