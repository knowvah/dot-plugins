// The engine rules exist twice: in the VS Code extension (TypeScript) and in this plugin (Kotlin). This test
// and `EngineCasesTest.kt` read one table, so the two cannot drift apart unseen.
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { BUILTIN_ENGINES, engineConflict, findEngineDirective, resolveEngine } from '../../../vscode/src/preview.ts';

type Engine = (typeof BUILTIN_ENGINES)[number];

interface EngineCase {
  name: string;
  text: string;
  override?: Engine;
  fallback: Engine;
  directive: { engine: Engine; line: number; start: number; end: number } | null;
  conflict: boolean;
  resolved: Engine;
}

const table = JSON.parse(readFileSync(new URL('../test/resources/engine-cases.json', import.meta.url), 'utf8')) as {
  engines: Engine[];
  cases: EngineCase[];
};

describe('the engine cases shared with Kotlin', () => {
  it('lists the engines in the extension\'s order', () => {
    expect(table.engines).toEqual(BUILTIN_ENGINES);
  });

  it('has cases to run', () => {
    expect(table.cases.length).toBeGreaterThan(30);
  });

  it.each(table.cases)('$name', ({ text, override, fallback, directive, conflict, resolved }) => {
    expect(findEngineDirective(text) ?? null).toEqual(directive);
    expect(engineConflict(text, override)).toEqual(conflict ? { ...directive, override } : undefined);
    expect(resolveEngine({ override, directive: directive?.engine, fallback })).toBe(resolved);
  });
});
