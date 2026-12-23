// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createMessages, errorText, needsLayoutText } from '../src/view/messages.js';

let parent: HTMLElement;
beforeEach(() => {
  vi.useFakeTimers();
  parent = document.createElement('div');
});
afterEach(() => void vi.useRealTimers());

describe('text', () => {
  it('says how many positions are missing, and names no command', () => {
    const none = needsLayoutText(1_200, 0);
    expect(none).toContain('None of the 1,200 nodes has a position');
    expect(none).toContain('Lay it out first');
    const some = needsLayoutText(10, 3);
    expect(some).toContain('7 of the 10 nodes have no position');
    expect(none + some).not.toMatch(/sfdp|-Tdot/);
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

  it.each([[59_900, '59.9 s'], [60_000, '1 min 00 s'], [754_300, '12 min 34 s'], [3_785_000, '1 h 03 min 05 s']])(
    'shows %d ms as %s', (ms, text) => {
      const messages = createMessages(parent);
      messages.progress('laying-out');
      vi.advanceTimersByTime(ms);
      expect(parent.textContent).toBe(`Laying out… ${text}`);
    });

  it('has a Cancel button only while there is something to cancel', () => {
    const messages = createMessages(parent);
    const button = () => parent.querySelector('button');
    const cancel = vi.fn();
    messages.progress('parsing');
    expect(button()).toBeNull();
    messages.progress('laying-out', cancel);
    expect(button()!.textContent).toBe('Cancel');
    button()!.click();
    expect(cancel).toHaveBeenCalledTimes(1);
    messages.progress('parsing');
    expect(button()).toBeNull();
    messages.progress('laying-out', cancel);
    messages.show('Done');
    expect(button()).toBeNull();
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
