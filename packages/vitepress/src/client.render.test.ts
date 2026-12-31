// @vitest-environment jsdom
// The whole way with the real engine: a client fence, the tag it becomes, and
// the component mounted with that tag's attributes. The order of concurrent
// renders is tested in client.race.test.ts, with a stand-in for the engine.
import { describe, it, expect, vi, beforeAll, afterEach } from 'vitest';
import MarkdownIt from 'markdown-it';
import { createApp, type App } from 'vue';
import { DotDiagram } from './client.js';
import { dotMarkdown } from './markdown-it.js';

/** Two nodes, and an edge with a bend that no engine would choose. */
const POSITIONED_DOT = 'digraph { a [pos="0,0"]; b [pos="100,0"]; a -> b [pos="e,73,0 27,0 40,30 60,30 63,5"] }';
/**
 * That edge as it is drawn when the engine keeps the file's route, which only nop2 does.
 * Output of dot-engine 2.21.3. If an upgrade changes it, render POSITIONED_DOT with nop2 again.
 */
const KEPT_ROUTE = 'M54,-18C67,-48 87,-48 90,-23';

let app: App | undefined;
let host: HTMLElement | undefined;

beforeAll(() => {
  // Force the headless estimate measurer even though jsdom defines `document`.
  process.env.GV_TEXT_MEASURER = 'estimate';
  process.env.GV_FONT_QUIET = '1';
});

afterEach(() => {
  app?.unmount();
  host?.remove();
  app = undefined;
  host = undefined;
});

/** The `<DotDiagram>` tag that the plugin writes for a fence, as an element. */
function clientTag(info: string, body: string): Element {
  const md = new MarkdownIt();
  dotMarkdown(md);
  const page = document.createElement('div');
  page.innerHTML = md.render('```' + info + '\n' + body + '\n```\n');
  return page.querySelector('dotdiagram')!;
}

function mount(tag: Element): HTMLElement {
  host = document.createElement('div');
  document.body.appendChild(host);
  app = createApp(DotDiagram, {
    graph: tag.getAttribute('graph'),
    engine: tag.getAttribute('engine'),
    wrapperClass: tag.getAttribute('wrapper-class'),
  });
  app.mount(host);
  return host;
}

describe('DotDiagram (Vue) with the real engine', () => {
  it('keeps the edge routes of the file with engine=nop2', async () => {
    const el = mount(clientTag('dot engine=nop2 client', POSITIONED_DOT));
    // This wait includes the first load of the engine, within waitFor's default
    // of 1 s. Give it a longer timeout if that ever runs out on a busy machine.
    await vi.waitFor(() => expect(el.innerHTML).toContain(KEPT_ROUTE));
    expect(el.querySelector('.dot-diagram svg')).not.toBeNull();
  });
});
