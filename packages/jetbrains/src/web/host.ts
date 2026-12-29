// SPDX-License-Identifier: MIT
/**
 * The link between a page and Kotlin.
 *
 * Kotlin puts `dotHost` on the window once the page has loaded, then calls `dotHostReady`. It sends a message by
 * calling `dotReceive` with a JSON literal. Only strings cross to Kotlin, so a post is sent as JSON text.
 */

export interface HostWindow {
  /** Kotlin's function. Not there until the page has loaded. */
  dotHost?: (text: string) => void;
  dotHostReady?: () => void;
  dotReceive?: (message: unknown) => void;
}

export interface Host<ToPage, FromPage> {
  /** Sends to Kotlin, or keeps the message until Kotlin is ready. */
  post(message: FromPage): void;
  /** One handler: a later call replaces it. A message that comes before any handler is dropped. */
  onMessage(handler: (message: ToPage) => void): void;
}

export function connectHost<ToPage, FromPage>(scope: HostWindow = window as HostWindow): Host<ToPage, FromPage> {
  let waiting: string[] | undefined = [];
  let handler: ((message: ToPage) => void) | undefined;

  scope.dotHostReady = () => {
    const queued = waiting ?? [];
    waiting = undefined;
    for (const text of queued) scope.dotHost!(text);
  };
  scope.dotReceive = (message) => handler?.(message as ToPage);

  return {
    post(message) {
      const text = JSON.stringify(message);
      if (waiting) waiting.push(text);
      else scope.dotHost!(text);
    },
    onMessage(next) {
      handler = next;
    },
  };
}
