// SPDX-License-Identifier: MIT
/**
 * What every language feature needs from a document: its model, read once per version, and a boundary
 * that keeps a failing feature from showing anything but a line in the log.
 */
import { buildModel, type DotModel } from '@knowvah/dot-language';
import type * as vscode from 'vscode';
import { isWithinLimit } from './limits.js';

/** The language id of `.dot` and `.gv` files, as `package.json` declares it. */
export const DOT_LANGUAGE = 'dot';

type ModelSource = Pick<vscode.TextDocument, 'version' | 'getText'>;

/**
 * The model of each open document. The providers of one keystroke share one parse. Kept by the document
 * object, which VS Code makes anew when a file is opened again, so a closed document leaves nothing behind.
 */
export class DocumentModels {
  private readonly known = new WeakMap<ModelSource, { version: number; model: DotModel | null }>();

  /** The model of the document as it is now, or null when the document is over the size limit. */
  of(document: ModelSource): DotModel | null {
    const known = this.known.get(document);
    if (known?.version === document.version) return known.model;
    const text = document.getText();
    const model = isWithinLimit(text) ? buildModel(text) : null;
    this.known.set(document, { version: document.version, model });
    return model;
  }
}

/** The part of VS Code's log channel that is used here. */
export interface ErrorLog {
  error(message: string, ...args: unknown[]): void;
}

/** Runs a feature so that an error in it shows nothing. Each feature's first error goes to the log. */
export class Guard {
  private readonly reported = new Set<string>();

  constructor(private readonly log: ErrorLog) {}

  /** What `work` returns, or `fallback` when it throws. `feature` names the feature in the log. */
  run<T>(feature: string, fallback: T, work: () => T): T {
    try {
      return work();
    } catch (error) {
      if (!this.reported.has(feature)) {
        this.reported.add(feature);
        this.log.error(`DOT ${feature} failed; it shows nothing until the next change.`, error);
      }
      return fallback;
    }
  }
}
