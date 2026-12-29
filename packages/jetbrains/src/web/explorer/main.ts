// SPDX-License-Identifier: MIT
/** The script inside the explorer's page. It only connects the real parts; what the page does is in `page.ts`. */
import { createExplorer } from '@knowvah/dot-explorer';
import { connectHost } from '../host.js';
import type { FromExplorer, ToExplorer } from '../protocol.js';
import { createLayouts } from './layouts.js';
import { startPage } from './page.js';

/** The bundled workers as text. The build fills them in, because the policy allows only `blob:` workers. */
declare const DATA_WORKER_CODE: string;
declare const LAYOUT_WORKER_CODE: string;

const host = connectHost<ToExplorer, FromExplorer>();
const find = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;

// First, so that nothing blocked goes unnoticed.
document.addEventListener('securitypolicyviolation', ({ violatedDirective, blockedURI }) =>
  host.post({ type: 'violation', directive: violatedDirective, blocked: blockedURI }));

function blobWorker(code: string): Worker {
  const url = URL.createObjectURL(new Blob([code], { type: 'text/javascript' }));
  try {
    return new Worker(url);
  } finally {
    URL.revokeObjectURL(url);
  }
}

async function fetchBytes(url: string): Promise<ArrayBuffer> {
  const response = await fetch(url);
  if (!response.ok) throw new Error(`${url} answered ${response.status}`);
  return response.arrayBuffer();
}

host.onMessage(startPage({
  stage: find('stage'),
  bar: find('changed'),
  notice: find('notice'),
  reload: find<HTMLButtonElement>('reload'),
  root: document.documentElement,
  post: host.post,
  createWorker: () => blobWorker(DATA_WORKER_CODE),
  createExplorer,
  fetchBytes,
  layouts: createLayouts({
    createWorker: () => blobWorker(LAYOUT_WORKER_CODE),
    startTimer: (run, ms) => {
      const timer = setTimeout(run, ms);
      return () => clearTimeout(timer);
    },
  }),
  now: () => performance.now(),
}));
host.post({ type: 'ready' });
