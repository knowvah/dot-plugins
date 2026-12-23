// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { SearchResult } from '../src/data/protocol.js';
import type { GraphView } from '../src/view/graph-view.js';
import { createSearch } from '../src/view/search.js';

let root: HTMLElement;
let stage: HTMLElement;
let answers: { text: string; resolve(result: SearchResult | undefined): void }[];
let search: ReturnType<typeof createSearch>;
let graph: ReturnType<typeof fakeGraph>;

const fakeGraph = () => ({
  ready: Promise.resolve(), destroy: vi.fn(), setMatches: vi.fn<GraphView['setMatches']>(), jumpTo: vi.fn<GraphView['jumpTo']>(), toggleFocus: vi.fn(),
  fit: vi.fn(), glide: { press: vi.fn(), release: vi.fn(), stop: vi.fn() },
});

beforeEach(() => {
  Element.prototype.scrollIntoView = vi.fn();
  root = document.createElement('div');
  stage = document.createElement('div');
  stage.tabIndex = 0;
  root.append(stage);
  document.body.append(root);
  answers = [];
  const client = { search: (text: string) => new Promise<SearchResult | undefined>((resolve) => answers.push({ text, resolve })) };
  search = createSearch({ root, stage, client });
  graph = fakeGraph();
  search.attach(graph);
});
afterEach(() => root.remove());

const box = () => root.querySelector<HTMLElement>('[role="search"]')!;
const button = () => root.querySelector('button')!;
const input = () => root.querySelector('input')!;
const status = () => box().querySelector('[role="status"]')!.textContent;
const rows = () => [...root.querySelectorAll('li')];
const currentRow = () => rows().findIndex((row) => row.getAttribute('aria-selected') === 'true');
const settle = () => new Promise((resolve) => setTimeout(resolve));

function press(target: Element, key: string, init: KeyboardEventInit = {}): KeyboardEvent {
  const event = new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true, ...init });
  target.dispatchEvent(event);
  return event;
}
const type = (text: string) => {
  input().value = text;
  input().dispatchEvent(new InputEvent('input'));
};
/** Answers the latest search with this many matches: nodes 0, 10, 20 and so on. */
async function answer(count: number, listed = count, which = answers.length - 1): Promise<void> {
  answers[which]!.resolve({
    nodes: Uint32Array.from({ length: count }, (_, i) => i * 10),
    names: Array.from({ length: listed }, (_, i) => `node ${i}`),
  });
  await settle();
}
const lastMatches = () => [...graph.setMatches.mock.lastCall![0]];

describe('opening and closing', () => {
  it.each([
    ['/', {}], ['f', { ctrlKey: true }], ['f', { metaKey: true }], ['F', { ctrlKey: true }],
  ])('opens with %s %o', (key, init) => {
    expect(box().hidden).toBe(true);
    expect(press(stage, key, init).defaultPrevented).toBe(true);
    expect(box().hidden).toBe(false);
    expect(document.activeElement).toBe(input());
  });

  it.each([['f', {}], ['f', { ctrlKey: true, shiftKey: true }], ['/', { ctrlKey: true }]])('leaves %s %o alone', (key, init) => {
    expect(press(stage, key, init).defaultPrevented).toBe(false);
    expect(box().hidden).toBe(true);
  });

  it('opens with its button, and lets a slash be typed', () => {
    button().click();
    expect(box().hidden).toBe(false);
    expect(press(input(), '/').defaultPrevented).toBe(false);
  });

  it('closes with Escape, removes the highlights and returns to the graph, but keeps the text', async () => {
    button().click();
    type('node');
    await answer(2);
    expect(lastMatches()).toEqual([0, 10]);
    press(input(), 'Escape');
    expect(box().hidden).toBe(true);
    expect(lastMatches()).toEqual([]);
    expect(document.activeElement).toBe(stage);
    expect(press(stage, 'Escape').defaultPrevented).toBe(false);
    button().click();
    expect(answers.at(-1)!.text).toBe('node');
    expect(input().selectionEnd).toBe(4);
  });

  it('is not offered without a graph, and can still be closed', () => {
    button().click();
    search.detach();
    expect(button().hidden).toBe(true);
    press(input(), 'Escape');
    expect(box().hidden).toBe(true);
    expect(press(stage, '/').defaultPrevented).toBe(false);
    button().click();
    expect(box().hidden).toBe(true);
  });

  it('leaves nothing behind', () => {
    search.destroy();
    expect(root.childElementCount).toBe(1);
    expect(press(stage, '/').defaultPrevented).toBe(false);
  });
});

describe('results', () => {
  beforeEach(() => button().click());

  it('highlights every match, and lists the first with the full count', async () => {
    type('node');
    await answer(250, 100);
    expect(lastMatches()).toHaveLength(250);
    expect(rows()).toHaveLength(100);
    expect(status()).toBe('250 matches, first 100 listed');
    expect(input().getAttribute('aria-expanded')).toBe('true');
  });

  it('says so if nothing matches, and clears everything without text', async () => {
    type('zzz');
    await answer(0);
    expect(status()).toBe('No matches');
    press(input(), 'Enter');
    await settle();
    expect(graph.jumpTo).not.toHaveBeenCalled();
    type('');
    expect([status(), rows().length, answers.length]).toEqual(['', 0, 1]);
  });

  it('shows names as text, and a name for an empty one', async () => {
    type('x');
    answers[0]!.resolve({ nodes: Uint32Array.of(0, 1), names: ['<img src=x onerror=alert(1)>', ''] });
    await settle();
    expect(rows().map((row) => row.textContent)).toEqual(['<img src=x onerror=alert(1)>', '""']);
    expect(root.querySelector('img')).toBeNull();
  });

  it('ignores answers to text that has changed, and those that never come', async () => {
    type('a');
    type('ab');
    await answer(3, 3, 0);
    expect(rows()).toHaveLength(0);
    answers[1]!.resolve(undefined);
    await settle();
    expect(status()).toBe('');
  });

  it('ignores an answer that comes after closing', async () => {
    type('a');
    press(input(), 'Escape');
    await answer(3);
    expect(lastMatches()).toEqual([]);
  });
});

describe('going through matches', () => {
  beforeEach(() => {
    button().click();
    type('node');
  });
  const jumps = () => graph.jumpTo.mock.calls.map(([node]) => node);

  it('steps with Enter and Shift+Enter, and round at the ends', async () => {
    await answer(3);
    for (const init of [{}, {}, { shiftKey: true }, { shiftKey: true }]) press(input(), 'Enter', init);
    await settle();
    expect(jumps()).toEqual([0, 10, 0, 20]);
    expect([status(), currentRow()]).toEqual(['3 of 3', 2]);
    expect(input().getAttribute('aria-activedescendant')).toBe(rows()[2]!.id);
    expect(document.activeElement).toBe(input());
  });

  it('steps with the arrow keys too, and leaves other keys to the input', async () => {
    await answer(3);
    expect(press(input(), 'ArrowDown').defaultPrevented).toBe(true);
    press(input(), 'ArrowUp');
    expect(press(input(), 'ArrowLeft').defaultPrevented).toBe(false);
    press(input(), 'Enter', { isComposing: true });
    await settle();
    expect(jumps()).toEqual([0, 20]);
  });

  it('waits for the answer if Enter comes first', async () => {
    press(input(), 'Enter');
    await settle();
    expect(jumps()).toEqual([]);
    await answer(2);
    expect(jumps()).toEqual([0]);
  });

  it('goes on past the listed matches', async () => {
    await answer(5, 2);
    for (let i = 0; i < 3; i++) press(input(), 'Enter');
    await settle();
    expect([jumps().at(-1), status(), currentRow()]).toEqual([20, '3 of 5', -1]);
    expect(input().hasAttribute('aria-activedescendant')).toBe(false);
  });

  it('jumps to a match that is clicked, and goes on from there', async () => {
    await answer(3);
    rows()[1]!.click();
    root.querySelector('ul')!.click();
    press(input(), 'Enter');
    await settle();
    expect(jumps()).toEqual([10, 20]);
  });
});

it('repeats the search for the next graph, but only if the box is open', async () => {
  button().click();
  type('node');
  await answer(2);
  search.detach();
  expect(rows()).toHaveLength(0);
  graph = fakeGraph();
  search.attach(graph);
  expect(answers.map(({ text }) => text)).toEqual(['node', 'node']);
  await answer(1);
  expect(lastMatches()).toEqual([0]);

  press(input(), 'Escape');
  search.detach();
  search.attach(graph);
  expect(answers).toHaveLength(2);
});
