// Runs in a browser: draws a file as the explorer does, next to the SVG that the preview shows, and compares them.
import { parse } from '@knowvah/dot-engine';
import { readGraph } from '@knowvah/dot-engine/api';
import { answer } from '../../src/data/answer.js';
import { createColumns } from '../../src/data/columns.js';
import { extract, type SceneData } from '../../src/data/extract.js';
import { readImages } from '../../src/data/images.js';
import type { Drawings } from '../../src/data/protocol.js';
import { buildEdgeIndex, buildNodeIndex, openIndex } from '../../src/data/spatial.js';
import type { Size, View } from '../../src/logic/camera.js';
import type { Drawing } from '../../src/logic/xdot.js';
import { createExactCanvas } from '../../src/render/exact-canvas.js';
import { createExact } from '../../src/view/exact.js';
import { MAX_DIFFERENT } from './max-different.js';

export interface Comparison {
  /** Pixels that look different, for every pixel that is not blank in the preview. */
  different: number;
  /** A PNG as a data URL: the preview, the explorer, and where they differ. */
  picture: string;
}

/** Pixels per point, unless the picture would be too large. */
const ZOOM = 2;
const MAX_SIZE = 2_400;
/** Out of 255, after a slight blur. Thin lines may be half a pixel apart. */
const VISIBLE = 60;
/** Images arrive after the rest. */
const IMAGES_WITHIN_MS = 5_000;

/** The explorer draws only images whose data is in the file. */
const NOT_DRAWN = 'image:not([*|href^="data:"])';

/** The SVG as an image, and where point 0,0 of the file is in it. */
async function drawPreview(svg: string) {
  const root = new DOMParser().parseFromString(svg, 'image/svg+xml').documentElement;
  const graph = root.querySelector('g.graph')!;
  graph.querySelectorAll(NOT_DRAWN).forEach((element) => element.remove());
  const [, , width, height] = root.getAttribute('viewBox')!.split(' ').map(Number) as [number, number, number, number];
  const [, own, angle, left, top] =
    /scale\((\S+) .*rotate\((\S+)\).*translate\((\S+) (\S+)\)/.exec(graph.getAttribute('transform')!)!.map(Number) as number[];
  const zoom = Math.min(ZOOM, MAX_SIZE / Math.max(width, height));
  const size: Size = { width: Math.ceil(width * zoom), height: Math.ceil(height * zoom) };
  root.setAttribute('width', String(width * zoom));
  root.setAttribute('height', String(height * zoom));
  const image = new Image();
  image.src = `data:image/svg+xml,${encodeURIComponent(new XMLSerializer().serializeToString(root))}`;
  await image.decode();
  const pixelsPerPoint = zoom * own!;
  const origin = new DOMMatrix().scale(pixelsPerPoint).rotate(angle!).translate(left!, top!).transformPoint({ x: 0, y: 0 });
  return { image, size, pixelsPerPoint, origin };
}

const NO_FOCUS = () => {
  throw new Error('Not used here');
};
async function drawingOf(scene: SceneData, columns: ReturnType<typeof createColumns>, view: View, size: Size): Promise<Drawing> {
  const exact = createExact({
    source: { scene, nodes: openIndex(buildNodeIndex(scene)), edges: openIndex(buildEdgeIndex(scene)) },
    client: { drawings: async (query) => answer({ columns, focus: NO_FOCUS }, { type: 'drawings', ...query }) as Drawings },
    onArrived: () => {},
  });
  await exact.prepare(view, size);
  const drawing = exact.drawingOf(view, size);
  if (!drawing) throw new Error('There are too many items to draw exactly');
  return drawing;
}

function pixelsOf(source: CanvasImageSource, { width, height }: Size): Uint8ClampedArray {
  const context = new OffscreenCanvas(width, height).getContext('2d')!;
  context.fillStyle = '#fff';
  context.fillRect(0, 0, width, height);
  context.filter = 'blur(1px)';
  context.drawImage(source, 0, 0);
  return context.getImageData(0, 0, width, height).data;
}

function findDifferences(preview: Uint8ClampedArray, explorer: Uint8ClampedArray, { width, height }: Size) {
  const marks = new ImageData(width, height);
  let [different, drawn] = [0, 0];
  for (let i = 0; i < preview.length; i += 4) {
    const parts = [0, 1, 2];
    if (parts.some((part) => preview[i + part]! < 255 - VISIBLE)) drawn++;
    const isDifferent = parts.some((part) => Math.abs(preview[i + part]! - explorer[i + part]!) > VISIBLE);
    if (isDifferent) different++;
    marks.data.set(isDifferent ? [255, 0, 0, 255] : [255, 255, 255, 255], i);
  }
  return { marks, different: different / Math.max(1, drawn) };
}

async function compare(xdot: string, svg: string): Promise<Comparison> {
  const reader = readGraph(parse(xdot));
  const { scene } = extract(reader, readImages(reader));
  const { image, size, pixelsPerPoint, origin } = await drawPreview(svg);
  const { unit, left, bottom } = scene.geometry.frame;
  const scale = pixelsPerPoint / unit;
  const view = { scale, cx: left + (size.width / 2 - origin.x) / scale, cy: bottom - (size.height / 2 - origin.y) / scale };
  const stage = document.createElement('div');
  Object.assign(stage.style, { position: 'relative', width: `${size.width}px`, height: `${size.height}px` });
  document.body.replaceChildren(stage);
  createExactCanvas(stage, scene.geometry).draw(view, await drawingOf(scene, createColumns(reader), view, size));
  const canvas = stage.querySelector('canvas')!;
  const compareNow = () => findDifferences(pixelsOf(image, size), pixelsOf(canvas, size), size);
  let found = compareNow();
  const deadline = performance.now() + (scene.geometry.images.size > 0 ? IMAGES_WITHIN_MS : 0);
  while (found.different > MAX_DIFFERENT && performance.now() < deadline) {
    await new Promise(requestAnimationFrame);
    found = compareNow();
  }
  const { marks, different } = found;
  const picture = document.createElement('canvas');
  [picture.width, picture.height] = [size.width * 3, size.height];
  const context = picture.getContext('2d')!;
  context.drawImage(image, 0, 0);
  context.drawImage(canvas, size.width, 0);
  context.putImageData(marks, size.width * 2, 0);
  return { different, picture: picture.toDataURL() };
}

declare global {
  interface Window {
    compareWithPreview: typeof compare;
  }
}
window.compareWithPreview = compare;
