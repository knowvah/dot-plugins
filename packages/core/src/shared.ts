/**
 * Browser-safe pure helpers and option types shared by the build-time
 * markdown-it plugin and the client-side Vue component. No Node built-ins here.
 */
import type { EngineName, GvError } from '@knowvah/dot-engine';

/** How a diagram is rendered: at build time (inline static SVG) or client-side. */
export type RenderMode = 'build' | 'client';

/** Options for the DOT-rendering plugin. */
export interface DotPluginOptions {
  /**
   * The fenced-code info-string that triggers rendering. Default `"dot"`.
   * Set to e.g. `"graphviz"` to render ```` ```graphviz ```` while leaving
   * ```` ```dot ```` blocks as normal syntax-highlighted source.
   */
  renderLanguage?: string;
  /**
   * Default render mode. `"build"` (default) renders to inline SVG during the
   * VitePress build; `"client"` renders in the browser on mount (requires the
   * `DotDiagram` component registered in your theme). Per-block override
   * (space-separated in the fence info): ```` ```dot client ```` or
   * ```` ```dot build ````.
   */
  mode?: RenderMode;
  /**
   * Layout engine used when a block does not specify one. Default `"dot"`.
   * Per-block override: ```` ```dot engine=neato ````.
   *
   * @remarks Use the space-separated form, not `{...}` — VitePress reserves
   * curly braces in fence info for line highlighting and strips them before
   * the plugin sees the info-string.
   */
  defaultEngine?: EngineName;
  /** CSS class on the wrapper `<div>` around each diagram. Default `"dot-diagram"`. */
  wrapperClass?: string;
  /**
   * Build mode only: render in a child process with this millisecond timeout,
   * so a non-terminating graph fails to an error panel instead of hanging the
   * build. Omit for fast in-process rendering (trusted author content).
   */
  timeout?: number;
  /**
   * Build mode only. `"panel"` (default) renders a readable error box on
   * failure; `"throw"` fails the build on the first bad diagram.
   */
  onError?: 'panel' | 'throw';
  /**
   * Remap graphviz's default black strokes/text to `currentColor` so diagrams
   * inherit the surrounding theme's text color (auto-adapts to dark mode with
   * no re-render). Default `false`.
   */
  useCurrentColor?: boolean;
}

const ESCAPE_MAP: Record<string, string> = {
  '&': '&amp;',
  '<': '&lt;',
  '>': '&gt;',
  '"': '&quot;',
  "'": '&#39;',
};

export function escapeHtml(s: string): string {
  return s.replace(/[&<>"']/g, (c) => ESCAPE_MAP[c]);
}

/**
 * Normalize a layout-engine name for case-insensitive matching. Graphviz engine
 * names are lowercase (`dot`, `neato`, …) and @knowvah/dot-engine throws on any other
 * spelling, so callers should normalize user-supplied names (`Neato`, `FDP`)
 * before rendering or comparing.
 */
export function normalizeEngine(engine: string): string {
  return engine.trim().toLowerCase();
}

/** The engine's code for a render that failed for a reason only `message` gives. */
export const RENDER_ERROR = 'RENDER_ERROR' satisfies GvError['code'];

/**
 * The one sentence to show for an error from the engine. That is its friendly
 * text, except for a `RENDER_ERROR`: there it only says that the graph could not
 * be rendered, and `message` says why, such as which node has no position.
 */
export function engineErrorText(
  { code, message, friendlyMessage }: Pick<GvError, 'code' | 'message' | 'friendlyMessage'>,
): string {
  return code === RENDER_ERROR ? message || friendlyMessage : friendlyMessage || message;
}

/** A parsed fence info-string. */
export interface ParsedFence {
  lang: string;
  noRender: boolean;
  engine?: string;
  mode?: RenderMode;
}

/** Parse a fence info-string: language + `no-render`/`client`/`build` flags + `engine=`. */
export function parseFenceInfo(info: string): ParsedFence {
  const trimmed = info.trim();
  const sp = trimmed.search(/\s/);
  const lang = sp === -1 ? trimmed : trimmed.slice(0, sp);
  const rest = sp === -1 ? '' : trimmed.slice(sp + 1);
  const rawEngine = rest.match(/\bengine\s*=\s*["']?([A-Za-z][\w-]*)["']?/)?.[1];
  const engine = rawEngine === undefined ? undefined : normalizeEngine(rawEngine);
  let mode: RenderMode | undefined;
  if (/\bclient\b/.test(rest)) mode = 'client';
  else if (/\bbuild\b/.test(rest)) mode = 'build';
  return { lang, noRender: /\bno-render\b/.test(rest), engine, mode };
}

const DOCUMENT_TYPE = '<!DOCTYPE';
const ROOT_ELEMENT = '<svg';

/** The start tag of a link. The engine escapes `<` and `>` in texts and in attributes. */
const LINK_TAG = /<a [^<>]*>/g;
const LINK_ADDRESS = / (?:xlink:)?href="([^"]*)"/g;

const NUMERIC_REFERENCE = /&#(?:x([\da-f]+)|(\d+));?/gi;
/** The named references that can stand in or before the scheme of an address. */
const NAMED_REFERENCE = /&(?:Tab|NewLine|colon);/g;
const MAX_CODE_POINT = 0x10ffff;
/** What a browser leaves out of an address before it reads the scheme. */
const IGNORED_IN_ADDRESS = /[\u0000-\u0020]/g;
const RUNS_SCRIPT = /^(?:(?:javascript|vbscript):|data:(?!image\/))/i;

function decodeNumeric(_reference: string, hex?: string, decimal?: string): string {
  const code = hex === undefined ? Number(decimal) : parseInt(hex, 16);
  return code <= MAX_CODE_POINT ? String.fromCodePoint(code) : '';
}

function runsScript(address: string): boolean {
  const decoded = address
    .replace(NUMERIC_REFERENCE, decodeNumeric)
    .replace(NAMED_REFERENCE, (name) => (name === '&colon;' ? ':' : ''));
  return RUNS_SCRIPT.test(decoded.replace(IGNORED_IN_ADDRESS, ''));
}

/** Take the address out of every link that would run a script. */
function withoutScriptLinks(svg: string): string {
  return svg.replace(LINK_TAG, (tag) =>
    tag.replace(LINK_ADDRESS, (attribute, address: string) => (runsScript(address) ? '' : attribute)));
}

/**
 * @knowvah/dot-engine emits a standalone SVG document (`<?xml ?>` prolog + `<!DOCTYPE>`
 * + comment). Strip everything before the root `<svg` so the fragment is valid
 * to embed inline inside HTML, and the address of every link that would run a script.
 *
 * The root is looked for after the last document type. The lines before that
 * hold the graph's `stylesheet` as the graph has it, which can look like a
 * drawing itself. After it, the engine escapes what comes from the graph.
 */
export function toInlineSvg(svg: string): string {
  const root = svg.indexOf(ROOT_ELEMENT, Math.max(0, svg.lastIndexOf(DOCUMENT_TYPE)));
  return withoutScriptLinks(root > 0 ? svg.slice(root) : svg);
}

/** Map graphviz's default black strokes/fills to `currentColor`. */
export function currentColorRemap(svg: string): string {
  return svg
    .replace(/(stroke|fill)="black"/g, '$1="currentColor"')
    .replace(/(stroke|fill)="#000000"/g, '$1="currentColor"')
    .replace(/(stroke|fill)="#000"/g, '$1="currentColor"');
}
