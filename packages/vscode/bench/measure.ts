// SPDX-License-Identifier: MIT
/** One benchmark run, inside VS Code's extension host. `run.mts` starts a new VS Code for each. */
import { execFileSync } from 'node:child_process';
import { writeFileSync } from 'node:fs';
import * as vscode from 'vscode';
import { treeMemoryMB, watchMemory } from '../../explorer/bench/memory.js';
import type { Job, Outcome } from './protocol.js';
import { drive, explorerMessages, openGraph } from './steps.js';

/** VS Code ends a closed webview's process only after 10 to 15 seconds. */
const SETTLE_MS = 20_000;
/** VS Code's main process, which started all the others. */
const MAIN_PID = Number(process.env.VSCODE_PID);

const settle = () => new Promise((resolve) => setTimeout(resolve, SETTLE_MS));
const memoryNow = () =>
  treeMemoryMB(execFileSync('ps', ['-axo', 'pid=,ppid=,rss='], { encoding: 'utf8', maxBuffer: 2 ** 24 }), MAIN_PID);

async function measureHidden(document: vscode.TextDocument): Promise<number> {
  await vscode.window.showTextDocument(document);
  await settle();
  const hiddenMB = memoryNow();
  const panels = vscode.window.tabGroups.all.flatMap(({ tabs }) => tabs)
    .filter(({ input }) => input instanceof vscode.TabInputWebview);
  await vscode.window.tabGroups.close(panels);
  await settle();
  return hiddenMB - memoryNow();
}

export async function run(): Promise<void> {
  const job = JSON.parse(process.env.DOT_BENCH_JOB!) as Job;
  const onMessage = await explorerMessages();
  const stopMemory = watchMemory(MAIN_PID);
  const { document, problems, firstViewMs, sendMs, sentBytes } = await openGraph(job, onMessage);
  const { display, frames, interaction } = await drive();
  const memoryMB = await stopMemory();
  const keptMB = job.measureHidden ? await measureHidden(document) : undefined;
  if (problems.length > 0) throw new Error(`The page reported problems: ${problems.join('; ')}`);
  const outcome: Outcome = {
    run: { firstViewMs, ...frames, memoryMB }, interaction, sendMs, sentBytes, keptMB, display,
    vscode: vscode.version,
  };
  writeFileSync(job.outFile, JSON.stringify(outcome));
}
