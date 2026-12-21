// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createMessages, errorText, needsLayoutText } from '../src/view/messages.js';

let parent: HTMLElement;
beforeEach(() => {
  vi.useFakeTimers();
  parent = document.createElement('div');
});
afterEach(() => void vi.useRealTimers());

const COMMAND = 'sfdp -Tdot in.gv > out.gv';

describe('text', () => {
  it('says how many positions are missing and how to add them', () => {
    const none = needsLayoutText(1_200, 0);
    expect(none).toContain('None of the 1,200 nodes has a position');
    expect(none).toContain(COMMAND);
    const some = needsLayoutText(10, 3);
    expect(some).toContain('7 of the 10 nodes have no position');
    expect(some).toContain(COMMAND);
    expect(needsLayoutText(10, 9)).toContain('1 of the 10 nodes has no position');
    expect(needsLayoutText(1, 0)).toContain('The only node has no position');
  });

  it('gives the line and column of an error when they are known', () => {
    expect(errorText({ message: 'Unexpected "]"', line: 3, column: 12 })).toBe('Line 3, column 12: Unexpected "]"');
    expect(errorText({ message: 'Out of memory' })).toBe('Out of memory');
  });
});

describe('the message box', () => {
  it('shows the step and the elapsed time, which keeps counting across steps', () => {
    const messages = createMessages(parent);
    messages.progress('starting');
    expect(parent.textContent).toBe('Starting… 0.0 s');
    vi.advanceTimersByTime(1_500);
    messages.progress('parsing');
    expect(parent.textContent).toBe('Parsing… 1.5 s');
    vi.advanceTimersByTime(1_000);
    expect(parent.textContent).toBe('Parsing… 2.5 s');
    messages.clear();
    expect(parent.textContent).toBe('');
    vi.advanceTimersByTime(1_000);
    expect(parent.textContent).toBe('');
    messages.progress('starting');
    expect(parent.textContent).toBe('Starting… 0.0 s');
  });

  it('shows markup as written, and adds no elements for it', () => {
    const messages = createMessages(parent);
    messages.show('plain');
    const elements = parent.querySelectorAll('*').length;
    const markup = '<img src=x onerror="alert(1)">&amp;';
    messages.show(markup);
    expect(parent.textContent).toBe(markup);
    expect(parent.querySelectorAll('*')).toHaveLength(elements);
  });

  it('stops counting when something else is shown, or when destroyed', () => {
    const messages = createMessages(parent);
    messages.progress('drawing');
    messages.show('Done');
    vi.advanceTimersByTime(1_000);
    expect(parent.textContent).toBe('Done');
    messages.progress('parsing');
    messages.destroy();
    expect(parent.childElementCount).toBe(0);
    expect(vi.getTimerCount()).toBe(0);
  });
});
