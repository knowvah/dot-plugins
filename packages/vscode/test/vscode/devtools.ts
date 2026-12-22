// SPDX-License-Identifier: MIT
/** Looks into VS Code's window and webviews through Chromium's debugging port. Extensions cannot do that. */
const port = process.env.DOT_TEST_DEBUG_PORT;
const POLL_MS = 100;
const WAIT_MS = 20_000;

interface Target {
  type: string;
  url: string;
  webSocketDebuggerUrl: string;
}
interface Command {
  method: string;
  params: object;
}
interface Reply {
  id?: number;
  result?: { result?: { value?: unknown }; exceptionDetails?: { exception?: { description?: string }; text: string } };
}

async function targets(): Promise<Target[]> {
  const response = await fetch(`http://127.0.0.1:${port}/json`);
  return (await response.json()) as Target[];
}

/** Sends one command, and returns what it evaluates to, if anything. */
function send(target: Target, command: Command): Promise<unknown> {
  return new Promise((resolve, reject) => {
    const socket = new WebSocket(target.webSocketDebuggerUrl);
    socket.onerror = () => reject(new Error(`Could not connect to ${target.type}`));
    socket.onclose = () => reject(new Error(`${target.type} closed before it answered`));
    socket.onopen = () =>
      socket.send(JSON.stringify({ id: 1, ...command }));
    socket.onmessage = ({ data }) => {
      const { id, result } = JSON.parse(String(data)) as Reply;
      if (id !== 1) return;
      const failure = result?.exceptionDetails;
      if (failure) reject(new Error(failure.exception?.description ?? failure.text));
      else resolve(result?.result?.value);
      socket.close();
    };
  });
}

const evaluate = (target: Target, expression: string) =>
  send(target, { method: 'Runtime.evaluate', params: { expression, returnByValue: true } });

export async function until<T>(what: string, attempt: () => Promise<T | undefined> | T | undefined): Promise<T> {
  const deadline = Date.now() + WAIT_MS;
  for (;;) {
    const value = await attempt();
    if (value !== undefined) return value;
    if (Date.now() > deadline) throw new Error(`Timed out waiting for ${what}`);
    await new Promise((resolve) => setTimeout(resolve, POLL_MS));
  }
}

/** Runs `body` in each webview page of this kind, and returns what the first one with an answer says. */
export function inWebview<T>(what: string, body: string): Promise<T> {
  // VS Code puts an extension's page in a frame inside the webview's own.
  const code = `(() => {
    const frame = document.getElementById('active-frame');
    const page = frame?.contentDocument;
    if (!page?.body) return undefined;
    ${body}
  })()`;
  return until(what, async () => {
    for (const target of await targets()) {
      if (!target.url.startsWith('vscode-webview:')) continue;
      const value = await evaluate(target, code).catch(() => undefined); // It may be closing.
      if (value !== undefined && value !== null) return value as T;
    }
    return undefined;
  });
}

const workbench = async () => (await targets()).find(({ type, url }) => type === 'page' && url.includes('workbench'));

/** Presses a letter with Cmd on a Mac and Ctrl elsewhere, as the user would: it goes wherever the focus is. */
export async function pressShortcut(letter: string): Promise<void> {
  const window = (await workbench())!;
  const isMac = process.platform === 'darwin';
  const key = {
    key: letter, code: `Key${letter.toUpperCase()}`, windowsVirtualKeyCode: letter.toUpperCase().charCodeAt(0),
    modifiers: isMac ? 4 : 2,
  };
  await send(window, { method: 'Input.dispatchKeyEvent', params: { type: 'rawKeyDown', ...key } });
  await send(window, { method: 'Input.dispatchKeyEvent', params: { type: 'keyUp', ...key } });
}

/** Runs `body` in the main window. */
export function inWorkbench<T>(what: string, body: string): Promise<T> {
  return until(what, async () => {
    const page = await workbench();
    const value = page && (await evaluate(page, `(() => { ${body} })()`));
    return value === null ? undefined : (value as T | undefined);
  });
}
