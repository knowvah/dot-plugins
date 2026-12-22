// SPDX-License-Identifier: MIT
/** VS Code calls `run` inside its extension host. */
import { join } from 'node:path';
import Mocha from 'mocha';

const TEST_TIMEOUT_MS = 60_000;

export function run(): Promise<void> {
  const mocha = new Mocha({ ui: 'bdd', timeout: TEST_TIMEOUT_MS, color: true });
  mocha.addFile(join(__dirname, 'suite.js'));
  return new Promise((resolve, reject) =>
    mocha.run((failures) => (failures > 0 ? reject(new Error(`${failures} tests failed`)) : resolve())));
}
