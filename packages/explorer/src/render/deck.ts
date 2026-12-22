// The thin layer that calls deck.gl. Anything with a decision in it belongs in a file that tests can reach.
import { Deck, OrthographicView } from '@deck.gl/core';
import { LineLayer, ScatterplotLayer } from '@deck.gl/layers';
import type { Device } from '@luma.gl/core';
import type { SceneData } from '../data/extract.js';
import type { View } from '../logic/camera.js';
import { type Marks, selectedNodes } from '../logic/marks.js';
import { MIN_NODE_RADIUS, NODE_RADIUS, sceneNodeRadius, SELECTED_RADIUS, SELECTED_WIDTH } from '../logic/sizes.js';
import { edgeEndPoints, pointsOf } from './draw-list.js';
import { createLabelCanvas, type LabelCanvas } from './label-canvas.js';
import type { CreateRenderer } from './renderer.js';
import {
  EDGE_COLOR, EDGE_WIDTH, fillParent, MATCH_COLOR, MATCH_RADIUS, MIN_MATCH_RADIUS, NODE_COLOR, SELECTED_COLOR,
} from './style.js';
import { keepSurface, type StartSurface } from './surface.js';
import { assertWebGL2, releaseContext } from './webgl.js';

const BYTES_PER_POINT = 2 * Float32Array.BYTES_PER_ELEMENT;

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
function createLayers({ nodeCount, edgeCount, positions }: SceneData, ends: Float32Array) {
  const end = { value: ends, size: 2, stride: 2 * BYTES_PER_POINT };
  return [
    new LineLayer({
      id: 'edges',
      data: {
        length: edgeCount,
        attributes: { getSourcePosition: { ...end, offset: 0 }, getTargetPosition: { ...end, offset: BYTES_PER_POINT } },
      },
      getColor: EDGE_COLOR,
      getWidth: EDGE_WIDTH,
      widthUnits: 'pixels',
    }),
    new ScatterplotLayer({
      id: 'nodes',
      data: { length: nodeCount, attributes: { getPosition: { value: positions, size: 2 } } },
      getFillColor: NODE_COLOR,
      getRadius: sceneNodeRadius(nodeCount),
      radiusUnits: 'common',
      radiusMinPixels: MIN_NODE_RADIUS,
      radiusMaxPixels: NODE_RADIUS,
    }),
  ];
}

/** Drawn over the graph. Nothing is added when nothing stands out. */
function createMarkLayers(scene: SceneData, ends: Float32Array, marks: Marks) {
  const { matches, selected } = marks;
  const points = (nodes: ArrayLike<number>) => ({
    length: nodes.length, attributes: { getPosition: { value: pointsOf(scene, nodes), size: 2 } },
  });
  const edge = selected?.kind === 'edge' ? [ends.subarray(selected.index * 4, selected.index * 4 + 4)] : [];
  return [
    edge.length > 0 && new LineLayer<Float32Array>({
      id: 'selected-edge',
      data: edge,
      getSourcePosition: ([x, y]) => [x!, y!],
      getTargetPosition: ([, , x, y]) => [x!, y!],
      getColor: SELECTED_COLOR,
      getWidth: SELECTED_WIDTH,
      widthUnits: 'pixels',
    }),
    matches.length > 0 && new ScatterplotLayer({
      id: 'matches',
      data: points(matches),
      getFillColor: MATCH_COLOR,
      getRadius: sceneNodeRadius(scene.nodeCount) * 2,
      radiusUnits: 'common',
      radiusMinPixels: MIN_MATCH_RADIUS,
      radiusMaxPixels: MATCH_RADIUS,
    }),
    selected?.kind === 'node' && new ScatterplotLayer({
      id: 'selected-node',
      data: points(selectedNodes(scene, marks)),
      filled: false,
      stroked: true,
      getLineColor: SELECTED_COLOR,
      getLineWidth: SELECTED_WIDTH,
      lineWidthUnits: 'pixels',
      getRadius: SELECTED_RADIUS,
      radiusUnits: 'pixels',
    }),
  ];
}

function deckSurface(parent: HTMLDivElement, scene: SceneData): StartSurface {
  const ends = edgeEndPoints(scene);
  return ({ view, marks }, { onLost, onError }) => {
    const layers = createLayers(scene, ends);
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
        layers: [...layers, ...createMarkLayers(scene, ends, marks)],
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
      setView(next) {
        deck.setProps({ viewState: viewState(next) });
        // Draw now rather than on deck.gl's next frame, so nodes and labels move together.
        deck.redraw('view changed');
      },
      setMarks(next) {
        deck.setProps({ layers: [...layers, ...createMarkLayers(scene, ends, next)] });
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
  let labelCanvas: LabelCanvas | undefined;
  return {
    async mount(container, scene, view) {
      assertWebGL2();
      container.append(graph);
      labelCanvas = createLabelCanvas(container);
      surface = keepSurface(deckSurface(graph, scene), onError);
      await surface.mount(view);
    },
    setView: (view) => surface?.setView(view),
    setMarks: (marks) => surface?.setMarks(marks),
    setLabels: (labels) => labelCanvas?.setLabels(labels),
    setArrows: (arrows) => labelCanvas?.setArrows(arrows),
    destroy() {
      surface?.destroy();
      labelCanvas?.destroy();
      graph.remove();
    },
  };
};
