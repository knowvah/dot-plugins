import { encodeBytes, parse, render } from '@knowvah/dot-engine';
import { LAYOUTS } from './graphs.ts';

let depth = 0;
const down = (): void => { depth++; down(); };
try { down(); } catch {}
console.log(`node ${process.version} stack depth: ${depth}`);
for (const { name, source, engine } of LAYOUTS) {
  if (name === 'random 1000 nodes, 1500 edges, dot') continue;
  const start = performance.now();
  try {
    const bytes = encodeBytes(render(parse(new TextEncoder().encode(source())), 'xdot', { engine }));
    console.log(`${name}: ok ${Math.round(performance.now() - start)} ms, ${bytes.byteLength} bytes`);
  } catch (error) {
    console.log(`${name}: ${(error as Error).name} ${String((error as Error).message).slice(0, 120)} after ${Math.round(performance.now() - start)} ms`);
  }
}
