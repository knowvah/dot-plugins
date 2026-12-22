// SPDX-License-Identifier: MIT
import type { Interaction, Run } from '../../explorer/bench/report.js';

/** What `run.mts` asks the script inside VS Code to do. */
export interface Graph {
  file: string;
  nodes: number;
  edges: number;
}
export interface Job extends Graph {
  /** Also measure `keptMB`, which takes 40 seconds. */
  measureHidden: boolean;
  /** Where to write the outcome. */
  outFile: string;
}

export interface Outcome {
  run: Omit<Run, 'load'>;
  interaction: Interaction;
  /** From the page being ready until it has the whole file: encoding and sending. */
  sendMs: number;
  sentBytes: number;
  /** What an explorer behind another tab costs: memory of all of VS Code, less the same once it is closed. */
  keptMB?: number;
  display: { gpu: string; hz: number; pixelRatio: number; size: string };
  vscode: string;
}

export interface RemoteJob {
  graphs: Graph[];
  outFile: string;
}

export interface RemoteOutcome {
  /** In the order of the job's graphs. */
  opened: { firstViewMs: number; sendMs: number; sentBytes: number; fps: number }[];
  vscode: string;
  extensionOn: string;
}
