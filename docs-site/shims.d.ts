/** `tsc` does not read `.vue` files, so a component is only known as one: see README.md in `.vitepress`. */
declare module '*.vue' {
  import type { DefineComponent } from 'vue';
  const component: DefineComponent<Record<string, unknown>>;
  export default component;
}

/** Vite puts a style sheet on the page; its import has no value. */
declare module '*.css';
declare module '@knowvah/theme/vitepress';
