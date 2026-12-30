// SPDX-License-Identifier: EPL-2.0
/**
 * The editor of a live sample: DOT text that redraws as the reader types, with
 * highlighting painted behind a transparent textarea.
 */
import { nextTick, onBeforeUnmount, ref, watch, type Ref } from 'vue';
import type { EngineName } from '@knowvah/dot-engine';
import type { Highlight } from './dot-tools.ts';
import { drawWithMessages, type DrawResult } from './draw-messages.ts';

/** How long after the last key the drawing follows. */
export const RENDER_DELAY_MS = 250;

/** Loads something once for every editor on the page. After a failure, the next call tries again. */
function once<T>(load: () => Promise<T>): () => Promise<T> {
  let loading: Promise<T> | undefined;
  return () => {
    loading ??= load().catch((error: unknown) => {
      loading = undefined;
      throw error;
    });
    return loading;
  };
}

const loadTools = once(() => import('./dot-tools.ts'));
const loadHighlight = once(async () => (await loadTools()).createDotHighlighter());

export interface DotEditor {
  /** The last good drawing; it stays when `failed` is set. */
  svg: Ref<string>;
  /** True while the text cannot be drawn. */
  failed: Ref<boolean>;
  /** True when that is because dot-engine could not be loaded. The next change tries again. */
  unavailable: Ref<boolean>;
  /** What to tell the reader: errors, and warnings once the text or the engine was changed. */
  messages: Ref<string[]>;
  highlighted: Ref<string>;
  /** True once the highlighter has painted a layer. */
  overlaid: Ref<boolean>;
  inputEl: Ref<HTMLTextAreaElement | null>;
  highlightEl: Ref<HTMLElement | null>;
  syncScroll: () => void;
  /** Draws, loads the highlighter, and from then on follows the text. Browser only. */
  start: () => Promise<void>;
}

type Layer = Pick<DotEditor, 'highlighted' | 'overlaid' | 'inputEl' | 'highlightEl' | 'syncScroll'>;

/** The highlighted text behind the textarea. Without it the text in the textarea is visible. */
function useHighlightLayer(source: Ref<string>): Layer & { load: () => Promise<void>; paint: () => void } {
  const highlighted = ref('');
  const overlaid = ref(false);
  const inputEl = ref<HTMLTextAreaElement | null>(null);
  const highlightEl = ref<HTMLElement | null>(null);
  let highlight: Highlight | undefined;

  function giveUp(error: unknown): void {
    highlight = undefined;
    highlighted.value = '';
    overlaid.value = false;
    console.warn('The highlighting of DOT text is not available', error);
  }

  function syncScroll(): void {
    if (!inputEl.value || !highlightEl.value) return;
    highlightEl.value.scrollTop = inputEl.value.scrollTop;
    highlightEl.value.scrollLeft = inputEl.value.scrollLeft;
  }

  function paint(): void {
    if (!highlight) return;
    try {
      // Trailing newline keeps the highlight layer's height in step with the
      // textarea while the last line is being typed.
      highlighted.value = highlight(`${source.value}\n`);
      overlaid.value = true;
      // The reader may have scrolled before the first layer was there.
      void nextTick(syncScroll);
    } catch (error) {
      giveUp(error);
    }
  }

  async function load(): Promise<void> {
    try {
      highlight = await loadHighlight();
    } catch (error) {
      giveUp(error);
    }
    paint();
  }

  return { highlighted, overlaid, inputEl, highlightEl, syncScroll, load, paint };
}

export function useDotEditor(source: Ref<string>, engine: Readonly<Ref<EngineName>>): DotEditor {
  const svg = ref('');
  const failed = ref(false);
  const unavailable = ref(false);
  const messages = ref<string[]>([]);
  const { load, paint, ...layer } = useHighlightLayer(source);
  let timer: ReturnType<typeof setTimeout> | undefined;
  let started = false;
  let removed = false;
  const original = { source: source.value, engine: engine.value };

  function show(drawn: DrawResult): void {
    const changed = source.value !== original.source || engine.value !== original.engine;
    unavailable.value = false;
    failed.value = drawn.svg === null;
    // A page's own samples may warn on purpose; that is not the reader's mistake.
    messages.value = failed.value || changed ? drawn.messages : [];
    if (drawn.svg !== null) svg.value = drawn.svg;
  }

  // Code review: rendering is synchronous with no size or time bound. Revisit (cap input or use
  // a Worker) if text can come from a URL or other people, or if large graphs freeze the tab.
  async function draw(): Promise<void> {
    try {
      const tools = await loadTools();
      if (!removed) show(drawWithMessages(tools, source.value, engine.value));
    } catch (error) {
      console.error('dot-engine could not be loaded', error);
      failed.value = true;
      unavailable.value = true;
    }
  }

  function scheduleDraw(): void {
    if (!started) return;
    clearTimeout(timer);
    timer = setTimeout(() => void draw(), RENDER_DELAY_MS);
  }

  async function start(): Promise<void> {
    if (started) return;
    started = true;
    await Promise.all([draw(), load()]);
  }

  watch(source, () => { scheduleDraw(); paint(); });
  watch(engine, scheduleDraw);
  onBeforeUnmount(() => {
    removed = true;
    clearTimeout(timer);
  });

  return { svg, failed, unavailable, messages, start, ...layer };
}
