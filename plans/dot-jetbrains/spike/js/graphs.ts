/** Graphs made the same way in the page and in Node, so their timings can be compared. */
export function chain(nodes: number): string {
  const lines = ['digraph chain {'];
  for (let i = 1; i < nodes; i++) lines.push(`n${i - 1} -> n${i};`);
  lines.push('}');
  return lines.join('\n');
}

export function random(nodes: number, edges: number): string {
  let seed = 12345;
  const next = () => (seed = (seed * 1103515245 + 12345) & 0x7fffffff);
  const lines = ['digraph random {'];
  for (let i = 0; i < edges; i++) lines.push(`n${next() % nodes} -> n${next() % nodes};`);
  lines.push('}');
  return lines.join('\n');
}

export const LAYOUTS: { name: string; source(): string; engine: string }[] = [
  { name: 'random 1000 nodes, 1500 edges, dot', source: () => random(1000, 1500), engine: 'dot' },
  { name: 'random 1000 nodes, 1500 edges, sfdp', source: () => random(1000, 1500), engine: 'sfdp' },
  { name: 'chain 5000, dot', source: () => chain(5000), engine: 'dot' },
  { name: 'chain 20000, dot', source: () => chain(20000), engine: 'dot' },
  { name: 'chain 50000, dot', source: () => chain(50000), engine: 'dot' },
];
