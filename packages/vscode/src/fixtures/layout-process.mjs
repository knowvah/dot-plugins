// SPDX-License-Identifier: MIT
// Stands in for the layout process. The graph's text says what it should do.
import { writeFileSync } from 'node:fs';

const actions = {
  echo: (engine) => process.send({ source: new TextEncoder().encode(`laid out with ${engine}`) }),
  fail: () => process.send({ error: 'Line 1, column 2: bad graph' }),
  hang: () => { for (;;) { /* like a long layout */ } },
  memory: () => {
    // What V8 prints before it aborts. Only an exit here, because macOS keeps a report of each abort.
    process.stderr.write('FATAL ERROR: Allocation failed - JavaScript heap out of memory\n', () => process.exit(134));
  },
  crash: () => process.exit(3),
};

process.once('message', ({ source, engine }) => {
  const [action, pidFile] = new TextDecoder().decode(source).split(' ');
  if (pidFile) writeFileSync(pidFile, String(process.pid));
  actions[action](engine);
});
