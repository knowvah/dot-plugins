/** The live sample as a component that is loaded when a page has one, and what is there if that fails. */
import { defineAsyncComponent, defineComponent, h, type AsyncComponentLoader, type Component } from 'vue';
import { useTexts } from './use-texts.ts';

/** A tab that was open during a deployment asks for files that are gone; a bad connection may recover. */
const ATTEMPTS = 2;

/** In place of a sample that could not be loaded: its text. */
const SampleSource = defineComponent({
  props: { source: { type: String, required: true }, engine: String, error: null },
  setup(props) {
    const t = useTexts();
    return () => h('div', [h('pre', decodeURIComponent(props.source)), h('p', t.value.loadFailed)]);
  },
});

export const liveSample = (loader: AsyncComponentLoader): Component =>
  defineAsyncComponent({
    loader,
    errorComponent: SampleSource,
    onError(error, retry, fail, attempts) {
      if (attempts < ATTEMPTS) return retry();
      console.error('The live sample could not be loaded', error);
      fail();
    },
  });
