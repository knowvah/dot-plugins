type Style = Partial<CSSStyleDeclaration>;

/** The look of a panel over the graph. */
export const PANEL_STYLE: Style = {
  position: 'absolute', width: '280px', maxWidth: 'calc(100% - 16px)', boxSizing: 'border-box',
  font: '13px sans-serif', color: '#222', background: '#fff', border: '1px solid #bbb', borderRadius: '4px',
};

/** At the top of one side, clear of the on-screen controls if they are on that side. `controls.ts` sets the properties. */
export const sideStyle = (side: 'left' | 'right'): Style => ({
  [side]: '8px',
  top: `calc(8px + var(--top-${side}, 0px))`,
  maxHeight: `calc(100% - 16px - var(--top-${side}, 0px) - var(--bottom-${side}, 0px))`,
});

/**
 * Text from the file is only ever set through `textContent`, so it cannot become HTML or a link.
 * Styles go through the style API, because inline markup styles break a nonce policy.
 */
export function element<K extends keyof HTMLElementTagNameMap>(tag: K, text: string, style: Style = {}) {
  const created = document.createElement(tag);
  created.textContent = text;
  Object.assign(created.style, style);
  return created;
}
