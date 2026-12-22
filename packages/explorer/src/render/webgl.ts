export function hasWebGL2(): boolean {
  const context = document.createElement('canvas').getContext('webgl2');
  if (context) releaseContext(context);
  return context !== null;
}

/** Throws a message for the user if WebGL2 is unavailable. */
export function assertWebGL2(): void {
  if (hasWebGL2()) return;
  throw new Error('This graph cannot be drawn because WebGL2 is not available here. Try the SVG preview instead.');
}

/** Browsers allow only a few contexts at once, so give this one back without waiting for garbage collection. */
export function releaseContext(context: WebGL2RenderingContext): void {
  context.getExtension('WEBGL_lose_context')?.loseContext();
}
