// SPDX-License-Identifier: MIT
/** Runs functions inside the explorer's page, through Chromium's debugging port. */
import { lookup } from 'node:dns/promises';
import { until } from '../test/vscode/devtools.js';

const port = process.env.DOT_TEST_DEBUG_PORT;

/** Chromium answers only to `localhost` or an IP address, so a container has to look up its host's. */
async function debuggerAddress(): Promise<string> {
  const host = process.env.DOT_TEST_DEBUG_HOST;
  return host ? (await lookup(host, 4)).address : '127.0.0.1';
}

interface Message {
  id?: number;
  method?: string;
  params?: { context?: { id: number } };
  result?: { result?: { value?: unknown }; exceptionDetails?: { text: string; exception?: { description?: string } } };
}
export interface ExplorerPage {
  /** `fn` is sent as text, so it may not use anything declared outside it. */
  call<A, R>(fn: (arg: A) => R | Promise<R>, arg: A): Promise<R>;
  close(): void;
}

async function connect(url: string) {
  const socket = new WebSocket(url);
  await new Promise((resolve, reject) => {
    socket.onopen = resolve;
    socket.onerror = () => reject(new Error('Could not connect to the webview'));
  });
  const waiting = new Map<number, (message: Message) => void>();
  /** One for each frame. The explorer's page is a frame inside the webview. */
  const contexts: number[] = [];
  socket.onmessage = ({ data }) => {
    const message = JSON.parse(String(data)) as Message;
    const answer = message.id === undefined ? undefined : waiting.get(message.id);
    if (typeof answer === 'function') answer(message);
    if (message.method === 'Runtime.executionContextCreated') contexts.push(message.params!.context!.id);
  };
  let nextId = 0;
  const send = (method: string, params: object = {}) =>
    new Promise<Message>((resolve) => {
      waiting.set(++nextId, resolve);
      socket.send(JSON.stringify({ id: nextId, method, params }));
    });
  const evaluate = async (contextId: number, expression: string): Promise<unknown> => {
    const { result } = await send('Runtime.evaluate', { contextId, expression, awaitPromise: true, returnByValue: true });
    const failure = result?.exceptionDetails;
    if (failure) throw new Error(failure.exception?.description ?? failure.text);
    return result?.result?.value;
  };
  await send('Runtime.enable');
  return { contexts, evaluate, close: () => socket.close() };
}

async function findPage(): Promise<ExplorerPage | undefined> {
  const response = await fetch(`http://${await debuggerAddress()}:${port}/json`);
  const targets = (await response.json()) as { url: string; webSocketDebuggerUrl: string }[];
  for (const { url, webSocketDebuggerUrl } of targets) {
    if (!url.startsWith('vscode-webview:')) continue;
    const { contexts, evaluate, close } = await connect(webSocketDebuggerUrl);
    for (const context of contexts) {
      if (!(await evaluate(context, `!!document.querySelector('#stage [tabindex="0"]')`))) continue;
      return {
        call: async <A, R>(fn: (arg: A) => R | Promise<R>, arg: A) =>
          (await evaluate(context, `(${fn.toString()})(${JSON.stringify(arg)})`)) as R,
        close,
      };
    }
    close();
  }
  return undefined;
}

export const openExplorerPage = () => until('the explorer page', findPage);
