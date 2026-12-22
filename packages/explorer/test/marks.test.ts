import { expect, it } from 'vitest';
import { NO_MARKS, RANK, rankNodes } from '../src/logic/marks.js';
import { sceneOf } from './helpers/scenes.js';

const { usual, match, selected } = RANK;
const SCENE = sceneOf('graph { a; b; c; d; c -- d }');
const matches = Uint32Array.of(0, 2);

it('ranks the selected node above matches, and matches above the rest', () => {
  expect([...rankNodes(SCENE, NO_MARKS)]).toEqual([usual, usual, usual, usual]);
  expect([...rankNodes(SCENE, { matches, selected: { kind: 'node', index: 2 } })]).toEqual([match, usual, selected, usual]);
});

it('ranks both ends of a selected edge', () => {
  expect([...rankNodes(SCENE, { matches, selected: { kind: 'edge', index: 0 } })]).toEqual([match, usual, selected, selected]);
});
