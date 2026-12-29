import { parseFenceInfo } from '@knowvah/dot-core';
import { describe, expect, it } from 'vitest';
import { fenceInfoFromClass } from './fence-info.js';

describe('fenceInfoFromClass', () => {
  it('gives the language of a plain fence', () => {
    expect(fenceInfoFromClass('language-dot')).toBe('dot');
  });

  it('puts the spaces back that the IDE wrote as hyphens', () => {
    expect(fenceInfoFromClass('language-dot-engine=neato')).toBe('dot engine=neato');
    expect(fenceInfoFromClass('language-dot-client-engine=fdp')).toBe('dot client engine=fdp');
  });

  it('keeps the hyphen of no-render', () => {
    expect(fenceInfoFromClass('language-dot-no-render')).toBe('dot no-render');
    expect(fenceInfoFromClass('language-dot-engine=neato-no-render')).toBe('dot engine=neato no-render');
    expect(fenceInfoFromClass('language-dot-no-render-engine=neato')).toBe('dot no-render engine=neato');
  });

  it('finds the language class among other classes', () => {
    expect(fenceInfoFromClass('hljs language-dot-engine=circo  highlighted')).toBe('dot engine=circo');
  });

  it('has nothing for a block without a language class', () => {
    expect(fenceInfoFromClass('')).toBeUndefined();
    expect(fenceInfoFromClass('hljs')).toBeUndefined();
    expect(fenceInfoFromClass('language-')).toBeUndefined();
    expect(fenceInfoFromClass('my-language-dot')).toBeUndefined();
  });

  it.each([
    ['language-dot', { lang: 'dot', noRender: false, engine: undefined, mode: undefined }],
    ['language-dot-engine=neato', { lang: 'dot', noRender: false, engine: 'neato', mode: undefined }],
    ['language-dot-engine=NEATO', { lang: 'dot', noRender: false, engine: 'neato', mode: undefined }],
    ['language-dot-no-render', { lang: 'dot', noRender: true, engine: undefined, mode: undefined }],
    ['language-dot-client', { lang: 'dot', noRender: false, engine: undefined, mode: 'client' }],
    ['language-python', { lang: 'python', noRender: false, engine: undefined, mode: undefined }],
    ['language-dotty', { lang: 'dotty', noRender: false, engine: undefined, mode: undefined }],
    ['language-c++', { lang: 'c++', noRender: false, engine: undefined, mode: undefined }],
  ])('%s reads as the fence info VS Code would see', (className, parsed) => {
    expect(parseFenceInfo(fenceInfoFromClass(className)!)).toEqual(parsed);
  });
});
