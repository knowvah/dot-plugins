import { parse } from '@knowvah/dot-engine';
import { readGraph } from '@knowvah/dot-engine/api';
import { describe, expect, it } from 'vitest';
import { isTurned, readBackdrop } from '../src/data/backdrop.js';
import { createBackdrop, MAX_CLUSTERS } from '../src/logic/backdrop.js';
import { sceneOf } from './helpers/scenes.js';

const FRAME = { unit: 1, left: 0, bottom: 0, turned: false };
const read = (source: string, frame = FRAME) => readBackdrop(readGraph(parse(source)), frame);
const PAGE = 'graph [bb="0,0,10,20", _draw_="C 7 -#ffc0cb P 4 0 0 0 20 10 20 10 0 "]';

describe('reading the page and clusters', () => {
  it('gives each its shape and label, in order, and none to a group that is only inside one', () => {
    const items = read(`digraph { ${PAGE}
      subgraph cluster_a { graph [bb="1,1,5,5", _draw_="A", _ldraw_="L"]; subgraph cluster_b { graph [bb="2,2,3,3", _draw_="B"]; b } }
      subgraph { c } subgraph cluster_d { graph [bb="6,6,7,7", _draw_="D"]; d } }`);
    expect(items.slice(1)).toEqual([
      { steps: ['A', 'L'], bounds: { minX: 1, minY: 1, maxX: 5, maxY: 5 } },
      { steps: ['B'], bounds: { minX: 2, minY: 2, maxX: 3, maxY: 3 } },
      { steps: ['D'], bounds: { minX: 6, minY: 6, maxX: 7, maxY: 7 } },
    ]);
  });

  it.each([
    ['label=none', -4, -4, 14, 24], ['pad=1', -72, -72, 82, 92], ['pad="1,0.5"', -72, -36, 82, 56], ['pad=wide', -4, -4, 14, 24],
  ])('covers the margin of the page too, with %j', (pad, minX, minY, maxX, maxY) => {
    const [page] = read(`graph { ${pad}; ${PAGE} }`);
    expect(page).toEqual({
      steps: [`C 7 -#ffc0cb P 4 ${minX} ${minY} ${minX} ${maxY} ${maxX} ${maxY} ${maxX} ${minY} `], bounds: { minX, minY, maxX, maxY },
    });
  });

  it('changes a color to the one of the web if the cluster, or what is around it, names it', () => {
    const steps = 'c 7 -#00ff00 ';
    const cluster = `subgraph cluster_a { graph [bb="0,0,1,1", _draw_="${steps}"]`;
    expect(read(`graph { graph [color=green]; subgraph s { ${cluster} } } }`)[0]!.steps).toEqual(['c 7 -#008000 ']);
    expect(read(`graph { ${cluster}; color=green } }`)[0]!.steps).toEqual(['c 7 -#008000 ']);
    expect(read(`graph { graph [color=green]; ${cluster}; color="#00ff00" } }`)[0]!.steps).toEqual([steps]);
  });

  it.each(['', 'bb="1,2,3"', 'bb="a,b,c,d"'])('leaves out a cluster without a place: %j', (box) => {
    expect(read(`graph { subgraph cluster_a { graph [_draw_="A" ${box}] } }`)).toEqual([]);
  });
});

describe('a page on its side', () => {
  it.each([
    ['rotate=90', true], ['rotate=0; landscape=true', false], ['orientation=land', true], ['orientation=Landscape', true],
    ['orientation=portrait', false], ['landscape=true', true], ['landscape=yes', true], ['landscape=1', true], ['landscape=false', false], ['', false],
  ])('with %j is %s', (attributes, expected) => {
    expect(isTurned(readGraph(parse(`graph { xdotversion=1.7; ${attributes} }`)))).toBe(expected);
  });

  it('counts only in a file that was drawn', () => {
    expect(isTurned(readGraph(parse('graph { rotate=90 }')))).toBe(false);
  });

  it('turns nodes, sizes, curves and clusters alike', () => {
    const { positions, geometry } = sceneOf(`graph { xdotversion=1.7; rotate=90; node [width=1, height=0.5];
      a [pos="0,0"]; b [pos="100,0"]; a -- b [pos="0,0 10,5 90,5 100,0"]
      subgraph cluster_a { graph [bb="0,0,100,10", _draw_="A"] } }`);
    const { unit, left, bottom } = geometry.frame;
    const points = (values: Float32Array) => Array.from(values, (value, i) => Math.round((value - (i % 2 === 0 ? left : bottom)) / unit) + 0);
    expect(points(positions)).toEqual([0, 0, 0, 100]);
    expect(points(geometry.curves)).toEqual([0, 0, -5, 10, -5, 90, 0, 100]);
    expect(Array.from(geometry.sizes.subarray(0, 2), (size) => Math.round(size / unit))).toEqual([36, 72]);
    const { minX, maxX, minY, maxY } = geometry.backdrop[0]!.bounds;
    expect(points(Float32Array.of(minX, minY, maxX, maxY))).toEqual([-10, 0, 0, 100]);
  });
});

describe('choosing what to draw', () => {
  const at = (x: number, size: number) => ({ steps: [`e ${x} 0 1 1 `], bounds: { minX: x, minY: 0, maxX: x + size, maxY: size } });
  const size = { width: 100, height: 100 };
  const shown = (items: ReturnType<typeof at>[], scale: number) =>
    createBackdrop(items)({ cx: 0, cy: 0, scale }, size).map(([step]) => (step?.op === 'oval' ? step.x : undefined));

  it('leaves out what is out of view or too small to see', () => {
    expect(shown([at(0, 10), at(1, 0.5), at(200, 10), at(-40, 10)], 4)).toEqual([0]);
    expect(shown([at(0, 10), at(1, 0.5)], 8)).toEqual([0, 1]);
  });

  it('draws only the largest of very many', () => {
    const drawn = shown(Array.from({ length: MAX_CLUSTERS + 50 }, (_, i) => at(0, i + 1)), 10);
    expect(drawn).toHaveLength(MAX_CLUSTERS);
  });
});
