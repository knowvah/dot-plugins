// @vitest-environment jsdom
import { beforeEach, describe, expect, it } from 'vitest';
import { connectHost, type HostWindow } from './host.js';
import type { FromExplorer, ToExplorer } from './protocol.js';

let scope: HostWindow;

beforeEach(() => {
  scope = {};
});

describe('connectHost', () => {
  it('queues posts until Kotlin says its function is there, then sends them in order as JSON', () => {
    const host = connectHost<ToExplorer, FromExplorer>(scope);
    host.post({ type: 'ready' });
    host.post({ type: 'received', byteLength: 12 });

    const sent: string[] = [];
    scope.dotHost = (text) => sent.push(text);
    scope.dotHostReady!();

    expect(sent).toEqual(['{"type":"ready"}', '{"type":"received","byteLength":12}']);
  });

  it('sends at once after that', () => {
    const host = connectHost<ToExplorer, FromExplorer>(scope);
    const sent: string[] = [];
    scope.dotHost = (text) => sent.push(text);
    scope.dotHostReady!();

    host.post({ type: 'reload' });

    expect(sent).toEqual(['{"type":"reload"}']);
  });

  it('sends each queued post once, even if Kotlin says it is ready twice', () => {
    const host = connectHost<ToExplorer, FromExplorer>(scope);
    host.post({ type: 'ready' });
    const sent: string[] = [];
    scope.dotHost = (text) => sent.push(text);

    scope.dotHostReady!();
    scope.dotHostReady!();

    expect(sent).toEqual(['{"type":"ready"}']);
  });

  it('gives a message from Kotlin to the handler', () => {
    const host = connectHost<ToExplorer, FromExplorer>(scope);
    const got: ToExplorer[] = [];
    host.onMessage((message) => got.push(message));

    scope.dotReceive!({ type: 'changed' });

    expect(got).toEqual([{ type: 'changed' }]);
  });

  it('drops a message that comes before any handler', () => {
    const host = connectHost<ToExplorer, FromExplorer>(scope);
    scope.dotReceive!({ type: 'changed' });
    const got: ToExplorer[] = [];
    host.onMessage((message) => got.push(message));

    expect(got).toEqual([]);
  });

  it('uses the page window when none is given', () => {
    const host = connectHost<ToExplorer, FromExplorer>();
    const sent: string[] = [];
    (window as HostWindow).dotHost = (text) => sent.push(text);
    (window as HostWindow).dotHostReady!();

    host.post({ type: 'ready' });

    expect(sent).toEqual(['{"type":"ready"}']);
  });
});
