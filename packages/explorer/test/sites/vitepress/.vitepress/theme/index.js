import DefaultTheme from 'vitepress/theme';
import { defineDotExplorer } from '@knowvah/dot-explorer/element';
import DotWorker from '@knowvah/dot-explorer/worker?worker';

export default {
  extends: DefaultTheme,
  enhanceApp() {
    defineDotExplorer({ createWorker: () => new DotWorker() });
  },
};
