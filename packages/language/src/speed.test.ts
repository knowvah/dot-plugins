import { describe, expect, it } from 'vitest';
import { diagnose } from './diagnostics.js';
import { buildModel } from './model.js';

/** The size of the generated text, in bytes; it is ASCII, so in characters too. */
const TEXT_BYTES = 500_000;
/** What the test asserts. The target on a quiet machine is 150 ms; the bound leaves room for a busy one. */
const BOUND_MS = 500;
const RUNS = 3;
const NODES_PER_CLUSTER = 20;
const SHAPES = ['box', 'ellipse', 'cylinder', 'diamond'];
const COLORS = ['lightyellow', '"#e0f0ff"', '"0.6 0.2 1"', 'gray90'];

function cluster(index: number): string {
  const lines = [`  subgraph cluster_${index} {`, `    label="Group ${index}"; style=rounded; color=gray40;`];
  for (let node = 0; node < NODES_PER_CLUSTER; node++) {
    const name = `n${index}_${node}`;
    const shape = SHAPES[node % SHAPES.length] as string;
    const fill = COLORS[(index + node) % COLORS.length] as string;
    lines.push(`    ${name} [label="Step ${node}", shape=${shape}, style=filled, fillcolor=${fill}];`);
    if (node > 0) lines.push(`    n${index}_${node - 1} -> ${name} [weight=${node}, color="red:blue"];`);
  }
  if (index > 0) lines.push(`    n${index - 1}_0 -> n${index}_0 [style=dashed, constraint=false];`);
  return `${lines.join('\n')}\n  }\n`;
}

/** A digraph of clusters of nodes with attributes and edges, at least `bytes` long. No real graph is used. */
function generate(bytes: number): string {
  const parts = ['digraph generated {\n  rankdir=LR;\n  node [fontname="Helvetica"];\n'];
  let size = 0;
  for (let index = 0; size < bytes; index++) {
    const part = cluster(index);
    parts.push(part);
    size += part.length;
  }
  parts.push('}\n');
  return parts.join('');
}

describe('a 500,000-byte graph', () => {
  const text = generate(TEXT_BYTES);

  it('is the size it says, and has no problems', () => {
    expect(text.length).toBeGreaterThanOrEqual(TEXT_BYTES);
    expect(text.length).toBeLessThan(TEXT_BYTES * 1.01);
    const model = buildModel(text);
    expect(diagnose(model)).toEqual([]);
    expect(model.nodes.length).toBeGreaterThan(10_000);
    expect(model.sites.length).toBeGreaterThan(20_000);
  });

  it(`is parsed and checked in under ${BOUND_MS} ms, best of ${RUNS} runs`, () => {
    const times: number[] = [];
    for (let run = 0; run < RUNS; run++) {
      const started = performance.now();
      diagnose(buildModel(text));
      times.push(performance.now() - started);
    }
    const best = Math.min(...times);
    // The number goes into the decision journal: DOT_LANGUAGE_SPEED=1 prints it.
    if (process.env.DOT_LANGUAGE_SPEED) process.stderr.write(`buildModel + diagnose: ${times.map((t) => t.toFixed(1)).join(', ')} ms\n`);
    expect(best).toBeLessThan(BOUND_MS);
  });
});
