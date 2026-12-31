/** Puts a component on a page of jsdom, and takes it off again after the test. */
import { createApp, type App, type Component } from 'vue';
import { onTestFinished } from 'vitest';

export interface Mounted {
  element: HTMLElement;
  app: App;
}

export function mount(component: Component, props: Record<string, unknown> = {}): Mounted {
  const element = document.createElement('div');
  document.body.append(element);
  const app = createApp(component, props);
  app.mount(element);
  onTestFinished(() => {
    app.unmount();
    element.remove();
  });
  return { element, app };
}
