// SPDX-License-Identifier: MIT
/**
 * The render worker's pure core: one request in, one result out. Kept apart from `render-worker.ts`, which owns
 * the worker's message port, so it is testable without a worker. As `packages/vscode/src/render-request.ts`.
 *
 * `renderDotSvg` never throws for a bad diagram: an unknown engine or a syntax error comes back as an error
 * result, so the page always gets an answer.
 */
import { renderDotSvg, resolveConfig, type ResolvedConfig } from '@knowvah/dot-core';
import type { EngineName } from '@knowvah/dot-engine';

export interface RenderRequest {
  dot: string;
  engine: string;
  /** Remap black strokes and text to `currentColor`, so the drawing follows the editor's theme. */
  useCurrentColor: boolean;
}

/** What crosses back from the worker: the inline SVG, or the first error. */
export interface RenderResult {
  svg?: string;
  error?: { friendlyMessage?: string; location?: { line: number; column: number } };
}

// One resolved config for each value of the setting, built at most once.
const configs = new Map<boolean, ResolvedConfig>();

function configFor(useCurrentColor: boolean): ResolvedConfig {
  let config = configs.get(useCurrentColor);
  if (config === undefined) {
    config = resolveConfig({ useCurrentColor });
    configs.set(useCurrentColor, config);
  }
  return config;
}

export function handleRenderRequest({ dot, engine, useCurrentColor }: RenderRequest): RenderResult {
  return renderDotSvg(dot, engine as EngineName, configFor(useCurrentColor));
}
