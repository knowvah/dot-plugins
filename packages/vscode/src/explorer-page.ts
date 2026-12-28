// SPDX-License-Identifier: MIT
/** The explorer panel's HTML. No `vscode` dependency. `webview/main.ts` runs inside it. */
import { randomBytes } from 'node:crypto';
import { escapeHtml } from '@knowvah/dot-core';

const NONCE_BYTES = 16;

/** The policy in docs/dot-explorer/design.md, "VS Code webview". Do not loosen it. */
const contentPolicy = (nonce: string) =>
  `default-src 'none'; script-src 'nonce-${nonce}'; worker-src blob:; img-src blob:; style-src 'nonce-${nonce}'`;

// The viewer always draws on white, so only the bar follows the theme.
const STYLE = `
  html, body { height: 100%; margin: 0; padding: 0; }
  body { display: flex; flex-direction: column; }
  #changed { display: flex; gap: 12px; align-items: center; padding: 6px 12px;
    font-family: var(--vscode-font-family); font-size: var(--vscode-font-size);
    color: var(--vscode-foreground); background: var(--vscode-editorWidget-background);
    border-bottom: 1px solid var(--vscode-widget-border, transparent); }
  #changed[hidden] { display: none; }
  #reload { font: inherit; padding: 4px 11px; border: 0; border-radius: 2px; cursor: pointer;
    color: var(--vscode-button-foreground); background: var(--vscode-button-background); }
  #reload:hover { background: var(--vscode-button-hoverBackground); }
  #reload:focus-visible { outline: 1px solid var(--vscode-focusBorder); outline-offset: 2px; }
  #stage { flex: 1; min-height: 0; }
`;

/** The page, with a new nonce. It never holds anything from the file. */
export function explorerPage(scriptUri: string): string {
  const nonce = randomBytes(NONCE_BYTES).toString('base64');
  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8">
<meta http-equiv="Content-Security-Policy" content="${contentPolicy(nonce)}">
<title>DOT Explorer</title>
<style nonce="${nonce}">${STYLE}</style>
</head>
<body>
<div id="changed" role="status" hidden><span id="notice"></span> <button id="reload" type="button">Reload</button></div>
<div id="stage"></div>
<script nonce="${nonce}" src="${escapeHtml(scriptUri)}"></script>
</body>
</html>`;
}
