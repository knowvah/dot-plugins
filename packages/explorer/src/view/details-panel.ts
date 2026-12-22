import type { Details } from '../data/protocol.js';
import type { Corner } from '../logic/camera.js';
import { element, PANEL_STYLE } from './elements.js';

export interface DetailsPanel {
  show(title: string, attributes: Details['attributes']): void;
  hide(): void;
  /** Where it is, while shown. */
  corner(): Corner;
  destroy(): void;
}

function attributeList(attributes: Details['attributes']): HTMLElement {
  if (attributes.length === 0) return element('p', 'No attributes', { margin: '8px 0 0', color: '#666' });
  const list = element('dl', '', { margin: '0' });
  for (const { key, value, html } of attributes) {
    list.append(
      element('dt', html ? `${key} (HTML)` : key, { marginTop: '8px', color: '#666' }),
      element('dd', value, { margin: '0' }),
    );
  }
  return list;
}

/** A panel over the graph with the attributes of one item. `onClose` is called when the user closes it. */
export function createDetailsPanel(parent: HTMLElement, onClose: () => void): DetailsPanel {
  const panel = element('section', '', {
    ...PANEL_STYLE, right: '8px', maxHeight: 'calc(100% - 16px)', overflow: 'auto', padding: '8px 12px',
    overflowWrap: 'anywhere', whiteSpace: 'pre-wrap', userSelect: 'text',
  });
  panel.setAttribute('aria-label', 'Details');
  // Focusable, so that the arrow keys can scroll it.
  panel.tabIndex = 0;
  panel.hidden = true;
  const title = element('h2', '', { margin: '0 24px 0 0', font: 'bold 14px sans-serif' });
  // A screen reader announces what was selected, but not every attribute.
  title.setAttribute('aria-live', 'polite');
  const close = element('button', '×', {
    position: 'absolute', right: '4px', top: '4px', width: '24px', height: '24px', padding: '0', border: '0',
    font: '18px sans-serif', color: '#222', background: 'transparent', cursor: 'pointer',
  });
  close.type = 'button';
  close.setAttribute('aria-label', 'Close details');
  close.addEventListener('click', onClose);
  panel.addEventListener('keydown', (event) => {
    if (event.key !== 'Escape') return;
    event.preventDefault();
    onClose();
  });
  const body = document.createElement('div');
  panel.append(title, close, body);
  parent.append(panel);
  return {
    show(name, attributes) {
      panel.hidden = false;
      title.textContent = name;
      body.replaceChildren(attributeList(attributes));
      panel.scrollTop = 0;
    },
    hide() {
      panel.hidden = true;
      title.textContent = '';
      body.replaceChildren();
    },
    corner: () => ({ left: panel.offsetLeft, bottom: panel.offsetTop + panel.offsetHeight }),
    destroy: () => panel.remove(),
  };
}
