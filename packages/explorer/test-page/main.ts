import { createExplorer, type Explorer, type OpenResult } from '../src/index.js';

/** The bundled worker as text. `build-page.mjs` fills it in, because the policy allows only `blob:` workers. */
declare const WORKER_CODE: string;

const find = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
const stage = find('stage');
const status = find('status');
const fileInput = find<HTMLInputElement>('file');
const cancelButton = find<HTMLButtonElement>('cancel');
const closeButton = find<HTMLButtonElement>('close');

let explorer: Explorer | undefined;

function createWorker(): Worker {
  const url = URL.createObjectURL(new Blob([WORKER_CODE], { type: 'text/javascript' }));
  try {
    return new Worker(url);
  } finally {
    URL.revokeObjectURL(url);
  }
}

function setStatus(name: string, text: string): void {
  status.dataset.status = name;
  status.textContent = text;
}

function describeResult(file: string, result: OpenResult): string {
  switch (result.status) {
    case 'ready':
      return `${file}: ${result.nodes.toLocaleString('en')} nodes, ${result.edges.toLocaleString('en')} edges`;
    case 'needs-layout':
      return `${file} needs a layout`;
    case 'cancelled':
      return `Cancelled ${file}`;
    case 'error':
      return `Could not open ${file}`;
  }
}

/** Counts opens, so that a replaced one does not report over the newer one. */
let latest = 0;

async function open(file: File): Promise<void> {
  const id = ++latest;
  setStatus('opening', `Opening ${file.name}`);
  cancelButton.disabled = closeButton.disabled = false;
  explorer ??= createExplorer(stage, {
    createWorker,
    clickToActivate: 'clickToActivate' in document.body.dataset,
    onError: (error) => setStatus('failed', error.message),
  });
  const result = await explorer.open(await file.arrayBuffer());
  if (id !== latest) return;
  cancelButton.disabled = true;
  setStatus(result.status, describeResult(file.name, result));
}

function close(): void {
  latest++;
  explorer?.dispose();
  explorer = undefined;
  cancelButton.disabled = closeButton.disabled = true;
  setStatus('closed', '');
}

fileInput.addEventListener('change', () => {
  const file = fileInput.files?.[0];
  if (file) void open(file);
});
cancelButton.addEventListener('click', () => explorer?.cancel());
closeButton.addEventListener('click', close);

addEventListener('dragover', (event) => {
  event.preventDefault();
  document.body.classList.add('dropping');
});
addEventListener('dragleave', () => document.body.classList.remove('dropping'));
addEventListener('drop', (event) => {
  event.preventDefault();
  document.body.classList.remove('dropping');
  const file = event.dataTransfer?.files[0];
  if (file) void open(file);
});
