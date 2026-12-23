// SPDX-License-Identifier: MIT
/** The script inside the explorer's page. */
import { createExplorer } from '@knowvah/dot-explorer';
import type { FromWebview, ToWebview } from '../explorer-protocol.js';
import { startPage } from './page.js';

/** The bundled worker as text. The build fills it in, because the policy allows only `blob:` workers. */
declare const WORKER_CODE: string;
declare function acquireVsCodeApi(): { postMessage(message: FromWebview): void };

const host = acquireVsCodeApi();
const post = (message: FromWebview) => host.postMessage(message);
const find = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;

// First, so that nothing blocked goes unnoticed.
document.addEventListener('securitypolicyviolation', ({ violatedDirective, blockedURI }) =>
  post({ type: 'violation', directive: violatedDirective, blocked: blockedURI }));

function createWorker(): Worker {
  const url = URL.createObjectURL(new Blob([WORKER_CODE], { type: 'text/javascript' }));
  try {
    return new Worker(url);
  } finally {
    URL.revokeObjectURL(url);
  }
}

// Messages arrive as tasks, so none can come between "ready" and the listener below.
const receive = startPage({
  stage: find('stage'),
  bar: find('changed'),
  notice: find('notice'),
  reload: find<HTMLButtonElement>('reload'),
  post,
  createWorker,
  createExplorer,
});
addEventListener('message', ({ data }: MessageEvent<ToWebview>) => receive(data));
