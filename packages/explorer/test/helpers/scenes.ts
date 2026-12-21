import { parse } from '@knowvah/dot-engine';
import { readGraph } from '@knowvah/dot-engine/api';
import { extract, type SceneData } from '../../src/data/extract.js';

export const sceneOf = (source: string): SceneData => extract(readGraph(parse(source))).scene;
