import { encodeBytes, parse, render } from '@knowvah/dot-engine';

onmessage = ({ data }: MessageEvent<{ source: Uint8Array; engine: string }>) => {
  const start = performance.now();
  try {
    const bytes = encodeBytes(render(parse(data.source), 'xdot', { engine: data.engine }));
    postMessage({ ok: true, ms: Math.round(performance.now() - start), bytes: bytes.byteLength });
  } catch (error) {
    const e = error as Error;
    postMessage({ ok: false, ms: Math.round(performance.now() - start), name: e?.name, error: String(e?.message ?? e).slice(0, 200) });
  }
};
