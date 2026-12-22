// SPDX-License-Identifier: MIT
/** Opens each graph once, inside the extension host of a Dev Container. Started by `remote.mts`. */
import { writeFileSync } from 'node:fs';
import * as vscode from 'vscode';
import type { RemoteOutcome, RemoteJob } from './protocol.js';
import { drive, explorerMessages, openGraph } from './steps.js';

export async function run(): Promise<void> {
  const { graphs, outFile } = JSON.parse(process.env.DOT_BENCH_JOB!) as RemoteJob;
  const onMessage = await explorerMessages();
  const opened: RemoteOutcome['opened'] = [];
  for (const graph of graphs) {
    const { problems, firstViewMs, sendMs, sentBytes } = await openGraph(graph, onMessage);
    const { frames } = await drive();
    if (problems.length > 0) throw new Error(`The page reported problems: ${problems.join('; ')}`);
    opened.push({ firstViewMs, sendMs, sentBytes, fps: frames.fps });
    await vscode.commands.executeCommand('workbench.action.closeAllEditors');
  }
  const outcome: RemoteOutcome = {
    opened, vscode: vscode.version, extensionOn: `${process.platform}, ${vscode.env.remoteName ?? 'local'}`,
  };
  writeFileSync(outFile, JSON.stringify(outcome));
}
