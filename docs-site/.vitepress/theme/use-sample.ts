// SPDX-License-Identifier: EPL-2.0
/**
 * What a live sample does. It is not in `DotSample.vue`, because `tsc` does not check the
 * script of a component.
 */
import { computed, onBeforeUnmount, onMounted, ref, useId, type ComputedRef, type Ref } from 'vue';
import type { BuiltinEngine } from '@knowvah/dot-engine';
import { scopeSvgIds } from '../sample-fence.ts';
import { drawingOnly, withoutScriptLinks } from './safe-svg.ts';
import { useDotEditor, type DotEditor } from './use-dot-editor.ts';

/** How far below the window a sample starts to draw. */
const LOAD_MARGIN = '200px';
const MIN_ROWS = 4;
const MAX_ROWS = 24;

export interface SampleProps {
  /** DOT text, percent-encoded by the fence rule. */
  source: string;
  engine: BuiltinEngine;
}

export interface Sample extends Omit<DotEditor, 'start'> {
  /** The element of the sample. */
  root: Ref<HTMLElement | null>;
  /** The text as the page has it. */
  original: string;
  text: Ref<string>;
  rows: number;
  /** The last good drawing, as a part of this page. */
  drawing: ComputedRef<string>;
  reset: () => void;
}

/** Calls `start` when the element comes near the window. It is there as soon as the sample is mounted. */
function useWhenNear(root: Ref<HTMLElement | null>, start: () => Promise<void>): void {
  let observer: IntersectionObserver | undefined;
  onMounted(() => {
    observer = new IntersectionObserver(
      (entries, self) => {
        if (!entries.some((e) => e.isIntersecting)) return;
        self.disconnect();
        void start();
      },
      { rootMargin: LOAD_MARGIN },
    );
    observer.observe(root.value!);
  });
  onBeforeUnmount(() => observer?.disconnect());
}

export function useSample(props: Readonly<SampleProps>): Sample {
  const original = decodeURIComponent(props.source);
  const text = ref(original);
  const { start, ...editor } = useDotEditor(text, computed(() => props.engine));

  const scope = `${useId()}-`;
  const drawing = computed(() => scopeSvgIds(withoutScriptLinks(drawingOnly(editor.svg.value)), scope));
  const rows = Math.min(MAX_ROWS, Math.max(MIN_ROWS, original.split('\n').length));

  /** The button disappears with the reset, so the focus goes back to the text, which is beside it. */
  function reset(): void {
    text.value = original;
    editor.inputEl.value!.focus();
  }

  const root = ref<HTMLElement | null>(null);
  useWhenNear(root, start);

  return { root, original, text, rows, drawing, reset, ...editor };
}
