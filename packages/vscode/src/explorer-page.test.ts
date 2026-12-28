import { describe, expect, it } from 'vitest';
import { explorerPage } from './explorer-page.js';

const SCRIPT = 'https://file.example/dist/explorer.js';
const policyOf = (html: string) => /Content-Security-Policy" content="([^"]*)"/.exec(html)![1];
const nonceOf = (html: string) => /script-src 'nonce-([^']+)'/.exec(policyOf(html))![1];

describe('explorerPage', () => {
  it('has exactly the policy in docs/dot-explorer/design.md', () => {
    const html = explorerPage(SCRIPT);
    const nonce = nonceOf(html);
    expect(policyOf(html)).toBe(
      `default-src 'none'; script-src 'nonce-${nonce}'; worker-src blob:; img-src blob:; style-src 'nonce-${nonce}'`,
    );
  });

  it('gives its script and style the nonce', () => {
    const html = explorerPage(SCRIPT);
    const nonce = nonceOf(html);
    expect(html).toContain(`<script nonce="${nonce}" src="${SCRIPT}"></script>`);
    expect(html).toContain(`<style nonce="${nonce}">`);
  });

  it('uses a new nonce each time, of at least 128 bits', () => {
    const nonces = [explorerPage(SCRIPT), explorerPage(SCRIPT)].map(nonceOf);
    expect(nonces[0]).not.toBe(nonces[1]);
    expect(Buffer.from(nonces[0], 'base64')).toHaveLength(16);
  });

  it('escapes the script address', () => {
    expect(explorerPage('https://x/"><b>')).toContain('src="https://x/&quot;&gt;&lt;b&gt;"');
  });
});
