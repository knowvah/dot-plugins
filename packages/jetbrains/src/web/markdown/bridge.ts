// SPDX-License-Identifier: MIT
/**
 * The script's work inside the IDE's Markdown preview: find each DOT code block and put its drawing in its place.
 * What VS Code's Markdown preview gets from `packages/vscode/src/markdown.ts`, done here in the page because the
 * IDE gives a plugin no hook into its Markdown renderer, only a script in the preview.
 *
 * The real parts (the document, the renderer, the timer) are passed in, so tests run it without an IDE. Nothing
 * of a block's text is ever logged.
 */
import { parseFenceInfo, resolveConfig, type DotSvgResult } from '@knowvah/dot-core';
import { fenceInfoFromClass } from './fence-info.js';

export interface MarkdownSettings {
  /** The engine of a block that names none. */
  defaultEngine: string;
  /** Draw black as `currentColor`, so a drawing takes the preview's text colour. */
  useCurrentColor: boolean;
}

export interface BridgeParts {
  document: Document;
  /** `renderDotSvg`: it answers with an error and does not throw for a bad graph. */
  render(dot: string, engine: string, useCurrentColor: boolean): DotSvgResult;
  /** The settings to start with. */
  settings: MarkdownSettings;
}

export interface Bridge {
  /** New settings: every drawing is made again from its source, if they differ from the ones in use. */
  setSettings(settings: MarkdownSettings): void;
  stop(): void;
}

/** A drawing or an error box in the page, with what it was made from. */
interface Drawn extends HTMLElement {
  dotSource?: string;
  /** The block's own engine, if its fence named one. */
  dotEngine?: string;
}

// The names VS Code's output has, from the same place it takes them: `.dot-diagram`, `.dot-diagram-error`, and
// the fence language `dot`.
const CONFIG = resolveConfig({});
const ERROR_CLASS = `${CONFIG.wrapperClass}-error`;
const DRAWN = `.${CONFIG.wrapperClass}, .${ERROR_CLASS}`;
const BLOCKS = 'pre > code';
/** Where in the Markdown source an element is from. The preview scrolls with the editor by it. */
const SOURCE_POSITION = 'md-src-pos';
const NO_REASON = 'The DOT graph could not be rendered.';

const FALLBACK: MarkdownSettings = { defaultEngine: CONFIG.defaultEngine, useCurrentColor: false };

function parsed(value: unknown): unknown {
  if (typeof value !== 'string') return value;
  try {
    return JSON.parse(value);
  } catch {
    return undefined;
  }
}

/** The settings from what Kotlin gave: an object, or JSON text from the preview's pipe. Anything wrong falls back. */
export function readSettings(value: unknown): MarkdownSettings {
  const given = (parsed(value) ?? {}) as Partial<Record<keyof MarkdownSettings, unknown>>;
  return {
    defaultEngine: typeof given.defaultEngine === 'string' ? given.defaultEngine : FALLBACK.defaultEngine,
    useCurrentColor: typeof given.useCurrentColor === 'boolean' ? given.useCurrentColor : FALLBACK.useCurrentColor,
  };
}

/**
 * The error box, as `errorPanel` in `packages/core/src/render.ts` writes it, built from nodes so that the
 * message goes in as text.
 */
function errorBox(document: Document, error: DotSvgResult['error']): HTMLElement {
  const box = document.createElement('div');
  box.className = ERROR_CLASS;
  box.setAttribute('role', 'alert');
  const code = (text: string): HTMLElement => Object.assign(document.createElement('code'), { textContent: text });
  box.append(Object.assign(document.createElement('strong'), { textContent: 'Graphviz render error' }));
  if (error?.location != null) box.append(' ', code(`line ${error.location.line}, column ${error.location.column}`));
  box.append(document.createElement('br'), error?.friendlyMessage ?? NO_REASON);
  // The engine's usage errors carry one sentence as both fields.
  if (error?.message && error.message !== error.friendlyMessage) box.append(document.createElement('br'), code(error.message));
  return box;
}

/** What a drawing depends on, as one text. No part can hold a NUL: an engine is a name, and DOT is text. */
const resultKey = (source: string, engine: string, { useCurrentColor }: MarkdownSettings): string =>
  `${engine}\0${useCurrentColor}\0${source}`;

/**
 * Layouts by what they were made from, for the drawings on the page only.
 *
 * The preview writes every block again at each edit of the Markdown file, which removes every drawing. Without
 * this, each keystroke anywhere in the file would lay every graph out again, on the thread the page scrolls on.
 */
class Layouts {
  private kept = new Map<string, DotSvgResult>();

  constructor(private readonly render: BridgeParts['render']) {}

  of(source: string, engine: string, settings: MarkdownSettings): DotSvgResult {
    const key = resultKey(source, engine, settings);
    let result = this.kept.get(key);
    if (result === undefined) {
      try {
        result = this.render(source, engine, settings.useCurrentColor);
      } catch {
        result = {};
      }
      this.kept.set(key, result);
    }
    return result;
  }

  /** Drops every layout but the ones with these keys. */
  keepOnly(keys: Iterable<string>): void {
    const wanted = new Set(keys);
    this.kept = new Map([...this.kept].filter(([key]) => wanted.has(key)));
  }
}

/** The drawing or the error box for a result, with what it was made from. */
function drawnNode(document: Document, { svg, error }: DotSvgResult): Drawn {
  if (svg == null) return errorBox(document, error);
  const node = document.createElement('div');
  node.className = CONFIG.wrapperClass;
  // The renderer's own SVG, as VS Code's preview takes it.
  node.innerHTML = svg;
  return node;
}

export function startBridge({ document, render, settings: initial }: BridgeParts): Bridge {
  const layouts = new Layouts(render);
  let settings = initial;
  let stopped = false;

  function draw(source: string, ownEngine: string | undefined, position: string | null): Drawn {
    const node = drawnNode(document, layouts.of(source, ownEngine ?? settings.defaultEngine, settings));
    node.dotSource = source;
    node.dotEngine = ownEngine;
    if (position !== null) node.setAttribute(SOURCE_POSITION, position);
    return node;
  }

  /** The drawings on the page that were made here. A Markdown file may hold HTML with the same class names. */
  const drawings = (): Drawn[] => [...document.querySelectorAll<Drawn>(DRAWN)].filter((drawn) => drawn.dotSource !== undefined);

  const forgetTheRest = (): void =>
    layouts.keepOnly(drawings().map((drawn) => resultKey(drawn.dotSource!, drawn.dotEngine ?? settings.defaultEngine, settings)));

  /** Draws the blocks that are DOT. The `<pre>` goes, not only the `<code>`, so the drawing is not styled as code. */
  function scan(): void {
    if (stopped) return;
    let drew = false;
    for (const code of document.querySelectorAll(BLOCKS)) {
      const info = parseFenceInfo(fenceInfoFromClass(code.className) ?? '');
      if (info.lang !== CONFIG.renderLanguage || info.noRender) continue;
      const block = code.parentElement!;
      // An element's text is never null; only a document's or a doctype's is.
      block.replaceWith(draw(code.textContent!, info.engine, block.getAttribute(SOURCE_POSITION)));
      drew = true;
    }
    if (drew) forgetTheRest();
  }

  // The preview writes its content again at every edit. The page is looked at as soon as the change is done and
  // before it is painted, so a block is never seen as code first. A scan changes the page too, which asks for
  // one more scan; that one finds no block left, changes nothing, and it ends there.
  const observer = new MutationObserver(scan);
  observer.observe(document.documentElement, { childList: true, subtree: true });

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', scan, { once: true });
  else scan();

  return {
    setSettings(next) {
      if (stopped || (next.defaultEngine === settings.defaultEngine && next.useCurrentColor === settings.useCurrentColor)) return;
      settings = next;
      for (const drawn of drawings()) drawn.replaceWith(draw(drawn.dotSource!, drawn.dotEngine, drawn.getAttribute(SOURCE_POSITION)));
      forgetTheRest();
    },
    stop() {
      stopped = true;
      observer.disconnect();
    },
  };
}
