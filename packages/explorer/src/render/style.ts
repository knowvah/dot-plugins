import { LABEL_FONT_SIZE } from '../logic/sizes.js';

/** Red, green, blue and opacity, each from 0 to 255. */
export type Rgba = [number, number, number, number];

export const NODE_COLOR: Rgba = [190, 50, 40, 255];
export const EDGE_COLOR: Rgba = [70, 100, 150, 90];
export const EDGE_WIDTH = 1;
export const ARROW_COLOR = 'rgb(70, 100, 150)';
export const LABEL_COLOR = '#222';
export const LABEL_FONT = `${LABEL_FONT_SIZE}px sans-serif`;

/** Fills the parent. Set through the style API, because inline markup styles break a nonce policy. */
export function fillParent(element: HTMLElement): void {
  Object.assign(element.style, { position: 'absolute', left: '0', top: '0', width: '100%', height: '100%' });
}
