// SPDX-License-Identifier: MIT
/** The script inside the preview's page. It only connects the real parts; what the page does is in `page.ts`. */
import { connectHost } from '../host.js';
import type { FromPreview, ToPreview } from '../protocol.js';
import { startPage, type RenderWorker } from './page.js';

/** The bundled render worker as text. The build fills it in, because the policy allows only `blob:` workers. */
declare const WORKER_CODE: string;

// First, so that nothing blocked goes unnoticed. The console is all the preview has: Kotlin may log it.
document.addEventListener('securitypolicyviolation', ({ violatedDirective, blockedURI }) =>
  console.warn(`The content policy blocked ${blockedURI} (${violatedDirective})`));

function createWorker(): RenderWorker {
  const url = URL.createObjectURL(new Blob([WORKER_CODE], { type: 'text/javascript' }));
  try {
    return new Worker(url);
  } finally {
    URL.revokeObjectURL(url);
  }
}

async function fetchText(url: string): Promise<string> {
  const response = await fetch(url);
  if (!response.ok) throw new Error(`${url} answered ${response.status}`);
  return response.text();
}

const host = connectHost<ToPreview, FromPreview>();
host.onMessage(startPage({
  stage: document.getElementById('stage')!,
  root: document.documentElement,
  post: host.post,
  fetchText,
  createWorker,
  startTimer: (run, ms) => {
    const timer = setTimeout(run, ms);
    return () => clearTimeout(timer);
  },
}));
host.post({ type: 'ready' });
