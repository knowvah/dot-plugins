// Kotlin sends a message to a page by running `window.dotReceive(<JSON>)` in it. `HostMessagesTest.kt` checks
// that Kotlin builds exactly the calls in this table; this test runs each call, to see that it parses as
// JavaScript and hands the page the same message, whatever the text holds.
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

interface ReceiveCase {
  name: string;
  message: unknown;
  call: string;
}

const cases = JSON.parse(readFileSync(new URL('../test/resources/receive-calls.json', import.meta.url), 'utf8')) as ReceiveCase[];

describe('the calls Kotlin makes into a page', () => {
  it('has cases to run', () => {
    expect(cases.length).toBeGreaterThanOrEqual(10);
  });

  it.each(cases)('$name: the call gives the message back', ({ message, call }) => {
    const received: unknown[] = [];
    const page = { dotReceive: (got: unknown) => received.push(got) };

    new Function('window', call)(page);

    expect(received).toEqual([message]);
  });

  it.each(cases)('$name: the call cannot end a script element or a line', ({ call }) => {
    expect(call).not.toMatch(/[<\u2028\u2029\n\r]/);
  });
});
