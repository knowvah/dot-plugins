import { expect, it } from 'vitest';

it('can be imported and called where there is no page', async () => {
  expect(globalThis.HTMLElement).toBeUndefined();
  const { defineDotExplorer, DotExplorerElement } = await import('../src/element.js');
  expect(defineDotExplorer()).toBeUndefined();
  expect(DotExplorerElement.observedAttributes).toEqual(['src']);
});
