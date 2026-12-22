import { LABEL_FONT_SIZE } from '../logic/sizes.js';

/** Red, green, blue and opacity, each from 0 to 255. */
export type Rgba = [number, number, number, number];

export const NODE_COLOR: Rgba = [190, 50, 40, 255];
export const EDGE_COLOR: Rgba = [70, 100, 150, 90];
export const EDGE_WIDTH = 1;
/** Matches: large enough to find in a graph that is zoomed out. */
export const MATCH_COLOR: Rgba = [255, 150, 0, 255];
export const MIN_MATCH_RADIUS = 2;
export const MATCH_RADIUS = 4;
export const SELECTED_COLOR: Rgba = [0, 90, 220, 255];
export const ARROW_COLOR = 'rgb(70, 100, 150)';
export const LABEL_COLOR = '#222';
export const LABEL_FONT = `${LABEL_FONT_SIZE}px sans-serif`;

/** Fills the parent. Set through the style API, because inline markup styles break a nonce policy. */
export function fillParent(element: HTMLElement): void {
  Object.assign(element.style, { position: 'absolute', left: '0', top: '0', width: '100%', height: '100%' });
}
