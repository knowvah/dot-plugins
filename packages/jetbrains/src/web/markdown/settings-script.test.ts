// Kotlin hands the Markdown script its settings as a small generated script that the preview loads first.
// `DotMarkdownResourcesTest.kt` checks that Kotlin writes exactly the scripts in this table; this test runs each
// one, to see that it parses as JavaScript and that the bridge reads the same two values from it.
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { readSettings } from './bridge.js';

interface SettingsCase {
  name: string;
  defaultEngine: string;
  useCurrentColor: boolean;
  script: string;
}

const cases = JSON.parse(readFileSync(new URL('../../test/resources/markdown-settings.json', import.meta.url), 'utf8')) as SettingsCase[];

describe('the settings script Kotlin makes for the Markdown preview', () => {
  it('has cases to run', () => {
    expect(cases.length).toBeGreaterThanOrEqual(5);
  });

  it.each(cases)('$name: the script sets exactly the two values', ({ defaultEngine, useCurrentColor, script }) => {
    const preview: { dotMarkdownSettings?: unknown } = {};

    new Function('window', script)(preview);

    expect(preview.dotMarkdownSettings).toEqual({ defaultEngine, useCurrentColor });
    expect(readSettings(preview.dotMarkdownSettings)).toEqual({ defaultEngine, useCurrentColor });
  });

  it.each(cases)('$name: the script cannot end a script element or a line', ({ script }) => {
    expect(script).not.toMatch(/[<\u2028\u2029\n\r]/);
  });
});
