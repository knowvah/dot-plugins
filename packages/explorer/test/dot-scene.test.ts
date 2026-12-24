import { describe, expect, it } from 'vitest';
import { createFocus, focusSource } from '../src/data/focus.js';
import { ARROW_AT } from '../src/logic/arrow.js';
import { createDotPainter, createDotScene, dotsOf, mix } from '../src/logic/dot-scene.js';
import { fakeFisheye } from './helpers/fake-fisheye.js';
import { sceneOf } from './helpers/scenes.js';

const graph = (attributes = '', count = 8) => sceneOf(`graph { ${attributes} node [width=1, height=0.5, shape=box, _draw_="c 7 -#ff0000 "];
  ${Array.from({ length: count }, (_, i) => `n${i} [pos="${i * 100},0"];${i > 0 ? ` n${i - 1} -- n${i};` : ''}`).join(' ')} }`);
/** Nodes 0 to 3, and one dot for the other four. */
function setUp(attributes?: string) {
  const source = graph(attributes);
  const { dots, bounds } = createFocus(focusSource(source), fakeFisheye)(0);
  return { source, dots, scene: createDotScene(source, dots, bounds)(dots) };
}
const four = (values: ArrayLike<number>, i: number) => Array.from({ length: 4 }, (_, each) => values[i * 4 + each]);

describe('a scene of dots', () => {
  const { scene, dots } = setUp();
  const { geometry } = scene;

  it('has a node for every dot, and text only for single nodes', () => {
    expect([scene.nodeCount, scene.edgeCount]).toEqual([5, 4]);
    expect([scene.labels.text, [...scene.labels.offsets]]).toEqual(['n0n1n2n3', [0, 2, 4, 6, 8, 8]]);
  });

  it('keeps the shape and colors of single nodes, and makes the rest ovals', () => {
    expect([...geometry.outlines]).toEqual([1, 1, 1, 1, 0]);
    expect(four(geometry.nodeLines, 0)).toEqual([255, 0, 0, 255]);
    expect(four(geometry.nodeLines, 4)).not.toEqual([255, 0, 0, 255]);
    expect(four(geometry.nodeFills, 4)[3]).toBe(255);
  });

  it('draws straight lines from outline to outline', () => {
    const line = [...geometry.curves.subarray(3 * 8, 4 * 8)];
    const [node, dot] = [dots.positions[6]! + dots.sizes[6]! / 2, dots.positions[8]! - dots.sizes[8]! / 2];
    expect(line[0]).toBeCloseTo(node);
    expect(line[6]).toBeCloseTo(dot);
    expect(line[2]).toBeCloseTo(node + (dot - node) / 3);
    expect([1, 3, 5, 7].map((i) => line[i])).toEqual([0, 0, 0, 0]);
  });

  it('has no clusters', () => {
    expect(geometry.backdrop).toEqual([]);
  });
});

it('draws nothing between dots that overlap or have the same place', () => {
  const { source, dots } = setUp();
  const scene = createDotScene(source, dots, source.geometry.bounds)({ positions: new Float32Array(10), sizes: dots.sizes });
  expect([...scene.geometry.curves].every((value) => value === 0)).toBe(true);
});

describe.each([['', 'as it is'], ['rotate=90;', 'turned']])('the exact drawing with %j', (attributes) => {
  const { source, dots, scene } = setUp(attributes);
  const { unit, left, bottom, turned } = source.geometry.frame;
  const painter = createDotPainter(source, dots);
  /** What the canvas does with a point of the file. */
  const toScene = (x: number, y: number) => (turned ? [left - y * unit, bottom + x * unit] : [left + x * unit, bottom + y * unit]);

  it('moves the steps of a node to its new place', () => {
    const steps = [{ op: 'font', name: 'x', size: 1 }] as const;
    const [[move, ...rest]] = painter.dotSteps(scene, 2, () => [steps]) as unknown as [[{ op: 'move'; dx: number; dy: number }, ...unknown[]]];
    expect(rest).toEqual(steps);
    const [fromX, fromY] = toScene(0, 0) as [number, number];
    const [toX, toY] = toScene(move.dx, move.dy) as [number, number];
    expect(source.positions[4]! + toX - fromX).toBeCloseTo(scene.positions[4]!, 5);
    expect(source.positions[5]! + toY - fromY).toBeCloseTo(scene.positions[5]!, 5);
  });

  it('draws a merged dot as a circle', () => {
    const [steps] = painter.dotSteps(scene, 4, () => []);
    const oval = steps!.at(-1) as { op: 'oval'; x: number; y: number; rx: number; ry: number };
    expect(oval.op).toBe('oval');
    expect(toScene(oval.x, oval.y)[0]).toBeCloseTo(scene.positions[8]!, 5);
    expect([oval.rx, oval.ry].map((r) => r * unit * 2)).toEqual([expect.closeTo(dots.sizes[8]!), expect.closeTo(dots.sizes[8]!)]);
  });

  it('draws the same lines', () => {
    const line = painter.edgeSteps(scene, 3).at(-1) as { op: 'line'; points: [number, number, number, number] };
    const { curves } = scene.geometry;
    expect(toScene(line.points[0], line.points[1])[0]).toBeCloseTo(curves[24]!, 5);
    expect(toScene(line.points[2], line.points[3])[0]).toBeCloseTo(curves[30]!, 5);
  });
});

it('draws an arrowhead at each end that has one, with its tip where the line ends', () => {
  const { source, dots, scene } = setUp();
  const arrows = Uint8Array.of(0, ARROW_AT.end, ARROW_AT.start, ARROW_AT.start | ARROW_AT.end);
  const { edgeSteps } = createDotPainter(source, { ...dots, arrows });
  const drawn = [0, 1, 2, 3].map((edge) => {
    const steps = edgeSteps(scene, edge);
    const { points: [fromX, , toX] } = steps.find(({ op }) => op === 'line') as { points: number[] };
    const heads = steps.filter(({ op }) => op === 'polygon') as unknown as { filled: boolean; points: number[] }[];
    // Which end the tip is on, and which way the rest of the head lies.
    return heads.map(({ filled, points: [tip, , back] }) => [filled, tip === toX ? 'end' : tip === fromX ? 'start' : 'neither', Math.sign(back! - tip!)]);
  });
  expect(drawn).toEqual([[], [[true, 'end', -1]], [[true, 'start', 1]], [[true, 'start', 1], [true, 'end', -1]]]);
});

it.each(['box', 'ellipse'])('ends a line in the middle of a node without a size: %s', (shape) => {
  const source = sceneOf(`graph { node [shape=${shape}, width=0, height=0]; a [pos="0,0"]; b [pos="100,0"]; a -- b }`);
  const { dots, bounds } = createFocus(focusSource(source), fakeFisheye)(0);
  const { curves } = createDotScene(source, dots, bounds)({ positions: dots.positions, sizes: new Float32Array(4) }).geometry;
  expect([curves[0], curves[6]]).toEqual([dots.positions[0], dots.positions[2]]);
});

it('ends a line on the outline of an oval', () => {
  const source = sceneOf('graph { node [width=1, height=0.5]; a [pos="0,0"]; b [pos="300,0"]; a -- b }');
  const { dots, bounds } = createFocus(focusSource(source), fakeFisheye)(0);
  const [line] = [createDotScene(source, dots, bounds)({ positions: Float32Array.of(0, 0, 3, 4), sizes: Float32Array.of(2, 1, 2, 1) }).geometry.curves];
  expect((line[0]! / 1) ** 2 + (line[1]! / 0.5) ** 2).toBeCloseTo(1);
  expect(((line[6]! - 3) / 1) ** 2 + ((line[7]! - 4) / 0.5) ** 2).toBeCloseTo(1);
});

it('finds the dots that hold some nodes', () => {
  expect([...dotsOf(Uint32Array.of(7, 1, 6), Uint32Array.of(0, 1, 2, 3, 4, 4, 10, 10))]).toEqual([1, 10]);
});

it('mixes two lists of numbers', () => {
  expect([...mix(Float32Array.of(0, 4), Float32Array.of(8, 0), 0.25)]).toEqual([2, 3]);
});
