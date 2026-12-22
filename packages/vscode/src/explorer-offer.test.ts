import { describe, expect, it, vi } from 'vitest';
import { createExplorerOffers, LARGE_FILE_BYTES } from './explorer-offer.js';

const FILE = 'file:///graphs/a.gv';
const OTHER = 'file:///graphs/b.gv';
const large = () => LARGE_FILE_BYTES;
const small = () => LARGE_FILE_BYTES - 1;

describe('createExplorerOffers', () => {
  it('starts at 500 KB', () => expect(LARGE_FILE_BYTES).toBe(500_000));

  it('offers a large file once, and each file separately', () => {
    const offers = createExplorerOffers();
    expect([offers.forSize(FILE, large), offers.forSize(FILE, large), offers.forSize(OTHER, large)]).toEqual([true, false, true]);
  });

  it('does not offer a small file, but still offers it once after timeouts', () => {
    const offers = createExplorerOffers();
    expect(offers.forSize(FILE, small)).toBe(false);
    expect([offers.forTimeout(FILE), offers.forTimeout(FILE)]).toEqual([true, false]);
  });

  it('offers a file that grows past the limit', () => {
    const offers = createExplorerOffers();
    expect([offers.forSize(FILE, small), offers.forSize(FILE, large)]).toEqual([false, true]);
  });

  it('makes one offer in all when a large file then times out', () => {
    const offers = createExplorerOffers();
    expect([offers.forSize(FILE, large), offers.forTimeout(FILE)]).toEqual([true, false]);
  });

  it('never offers a file that was already opened in the explorer', () => {
    const offers = createExplorerOffers();
    offers.opened(FILE);
    expect([offers.forSize(FILE, large), offers.forTimeout(FILE)]).toEqual([false, false]);
  });

  it('does not measure a file again once the answer is settled', () => {
    const offers = createExplorerOffers();
    const measure = vi.fn(large);
    offers.forSize(FILE, measure);
    offers.forSize(FILE, measure);
    expect(measure).toHaveBeenCalledTimes(1);
  });
});
