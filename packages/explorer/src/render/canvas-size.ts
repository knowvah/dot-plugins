/** Makes a canvas as large as its container, in device pixels. Setting a size clears a canvas, so only when it changes. */
export function matchSize(canvas: HTMLCanvasElement, container: HTMLElement, ratio: number): void {
  const width = Math.round(container.clientWidth * ratio);
  const height = Math.round(container.clientHeight * ratio);
  if (canvas.width !== width) canvas.width = width;
  if (canvas.height !== height) canvas.height = height;
}
