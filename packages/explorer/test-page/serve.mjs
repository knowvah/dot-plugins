// SPDX-License-Identifier: MIT
// Serves the test page on this machine only. Usage: pnpm --filter @knowvah/dot-explorer page [port]
import { createServer } from 'node:http';
import { buildScript, pageHtml } from './build-page.mjs';

const HOST = '127.0.0.1';
const DEFAULT_PORT = 5178;
const port = Number(process.argv[2] ?? DEFAULT_PORT);

const server = createServer((request, response) => {
  if (request.url !== '/') {
    response.writeHead(404).end();
    return;
  }
  // Build for each visit, so a reload shows the latest code.
  buildScript()
    .then(pageHtml)
    .then(
      (html) => response.writeHead(200, { 'content-type': 'text/html; charset=utf-8' }).end(html),
      (error) => {
        console.error(error);
        response.writeHead(500).end('The page could not be built. See the terminal.');
      },
    );
});
server.listen(port, HOST, () => console.log(`Test page: http://${HOST}:${port}/`));
