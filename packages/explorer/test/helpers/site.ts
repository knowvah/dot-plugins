import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import { extname } from 'node:path';

const TYPES: Record<string, string> = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.gv': 'text/plain',
};
/** As strict as a site with an explorer can be: files of its own, and nothing inline or evaluated. */
export const STRICT_POLICY =
  "default-src 'none'; script-src 'self'; worker-src 'self'; connect-src 'self'; style-src 'self'; img-src 'self'";

export type SiteFiles = Map<string, string | Uint8Array>;
export interface Site {
  url: string;
  /** Paths asked for, in order. */
  requests: string[];
  close(): void;
}

/** Serves files from memory. A folder is served by its index.html. */
export async function serveSite(files: SiteFiles, policy?: string): Promise<Site> {
  const requests: string[] = [];
  const server = createServer(({ url = '/' }, response) => {
    const { pathname } = new URL(url, 'http://site.test');
    requests.push(pathname);
    const path = pathname.endsWith('/') ? `${pathname}index.html` : pathname;
    const body = files.get(path);
    if (body === undefined) return void response.writeHead(404).end();
    const headers = { 'content-type': TYPES[extname(path)] ?? 'application/octet-stream' };
    response.writeHead(200, policy ? { ...headers, 'content-security-policy': policy } : headers).end(body);
  });
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  return {
    url: `http://127.0.0.1:${(server.address() as AddressInfo).port}/`,
    requests,
    close: () => void server.close(),
  };
}
