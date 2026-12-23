import { parse } from '@knowvah/dot-engine';
import { readGraph } from '@knowvah/dot-engine/api';
import { extract, type SceneData } from '../../src/data/extract.js';
import { fitView, type Size } from '../../src/logic/camera.js';

export const sceneOf = (source: string): SceneData => extract(readGraph(parse(source))).scene;

export const fitScene = ({ geometry: { bounds, frame } }: SceneData, size: Size) => fitView(bounds, frame.unit, size);
