// SPDX-License-Identifier: MIT
/** One explorer panel's layouts, of which only the newest matters. */
import type { FromWebview, ToWebview } from './explorer-protocol.js';
import { LayoutError, type LayoutService } from './layout-service.js';

export interface PanelLayoutParts {
  layouts: Pick<LayoutService, 'run'>;
  /** The engine to use now. Shown as well as used. */
  chooseEngine(): Promise<string>;
  onEngine(engine: string): void;
  post(message: ToWebview): void;
  /** Must never be given file contents. */
  log: { info(line: string): void; error(line: string): void };
}

export interface PanelLayout {
  /** The file now shown. Ends a layout of the one before. */
  setSource(source: Uint8Array): void;
  receive(message: Extract<FromWebview, { type: 'lay-out' | 'cancel-layout' }>): void;
  /** Whether the file shown needed a layout. */
  wasNeeded(): boolean;
  stop(): void;
}

export function createPanelLayout({ layouts, chooseEngine, onEngine, post, log }: PanelLayoutParts): PanelLayout {
  let source: Uint8Array | undefined;
  let needed = false;
  let running: { layout: number; controller: AbortController } | undefined;

  const stop = () => {
    running?.controller.abort();
    running = undefined;
  };
  const layOut = async (layout: number, text: Uint8Array): Promise<void> => {
    stop();
    const controller = new AbortController();
    const { signal } = controller;
    running = { layout, controller };
    const startedAt = performance.now();
    const engine = await chooseEngine();
    if (signal.aborted) return;
    onEngine(engine);
    try {
      const result = await layouts.run({ source: text, engine }, signal);
      if (signal.aborted) return;
      log.info(`laid out with ${engine} in ${((performance.now() - startedAt) / 1000).toFixed(1)} s`);
      // A copy, because the bytes may be part of a larger buffer.
      post({ type: 'laid-out', layout, bytes: new Uint8Array(result).buffer });
    } catch (error) {
      if (signal.aborted) return;
      log.error(`the ${engine} layout ${error instanceof LayoutError ? `ended: ${error.problem}` : 'failed'}`);
      post({ type: 'layout-failed', layout, message: (error as Error).message });
    }
  };

  return {
    setSource(next) {
      stop();
      source = next;
      needed = false;
    },
    receive({ type, layout }) {
      if (type === 'cancel-layout') {
        if (running?.layout === layout) stop();
      } else if (source) {
        needed = true;
        void layOut(layout, source);
      }
    },
    wasNeeded: () => needed,
    stop,
  };
}
