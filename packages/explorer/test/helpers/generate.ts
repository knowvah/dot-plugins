type Random = () => number;

/** mulberry32: small, fast and repeatable. */
export function seeded(seed: number): Random {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 2 ** 32;
  };
}

const POINTS_PER_CELL = 10;
const REGIONS = ['north', 'south', 'east', 'west'];

const nodeLine = (i: number, x: number, y: number, attributes: string) =>
  `\tn${i} [pos="${x.toFixed(4)},${y.toFixed(4)}", ${attributes}];`;
const edgeLine = (a: number, b: number) => `\tn${a} -- n${b};`;
const wrap = (kind: string, lines: string[]) => `${kind} generated {\n${lines.join('\n')}\n}\n`;

/** A jittered grid with one diagonal per cell: about three edges per node, like 4elt.gv. */
export function generateMesh(nodes: number, seed: number): string {
  const random = seeded(seed);
  const width = Math.ceil(Math.sqrt(nodes));
  const place = (cell: number) => (cell + (random() - 0.5) * 0.6) * POINTS_PER_CELL;
  const lines: string[] = [];
  for (let i = 0; i < nodes; i++) {
    const column = i % width;
    const row = Math.floor(i / width);
    lines.push(nodeLine(i, place(column), place(row), `area=${random().toFixed(3)}`));
    if (column > 0) lines.push(edgeLine(i - 1, i));
    if (row > 0) lines.push(edgeLine(i - width, i));
    if (column > 0 && row > 0) lines.push(edgeLine(i - width - 1, i));
  }
  return wrap('strict graph', lines);
}

/** Each node hangs off a random earlier one, so a few hubs form, like world.gv. */
export function generateTree(nodes: number, seed: number): string {
  const random = seeded(seed);
  const attributes = (i: number) => {
    const region = REGIONS[Math.floor(random() * REGIONS.length)]!;
    return `label="host ${i}", region=${region}`;
  };
  const points: { x: number; y: number; reach: number }[] = [{ x: 0, y: 0, reach: 1000 }];
  const lines = [nodeLine(0, 0, 0, attributes(0))];
  for (let i = 1; i < nodes; i++) {
    // Squaring favours early nodes, which makes hubs.
    const parentIndex = Math.floor(random() ** 2 * i);
    const parent = points[parentIndex]!;
    const angle = random() * 2 * Math.PI;
    const distance = parent.reach * (0.3 + 0.7 * random());
    const x = parent.x + Math.cos(angle) * distance;
    const y = parent.y + Math.sin(angle) * distance;
    points.push({ x, y, reach: parent.reach * 0.6 });
    lines.push(nodeLine(i, x, y, attributes(i)), edgeLine(parentIndex, i));
  }
  return wrap('graph', lines);
}
