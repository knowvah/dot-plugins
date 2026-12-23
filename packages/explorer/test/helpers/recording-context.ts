/** Like a real context, this one ignores it. */
export const UNKNOWN_COLOR = 'no-such-color';

/** A 2D context that keeps a list of what was called and set, such as `lineTo 1 2` and `lineWidth=2`. */
export function recordingContext(characterWidth = 10) {
  const log: string[] = [];
  const text = (value: unknown): string =>
    Array.isArray(value) ? `[${value.join(',')}]` : typeof value === 'object' ? 'gradient' : String(value);
  const call = (name: string) => (...values: unknown[]) => {
    log.push([name, ...values.map(text)].join(' '));
    if (name === 'measureText') {
      return { width: String(values[0]).length * characterWidth, fontBoundingBoxAscent: 900, fontBoundingBoxDescent: 300 };
    }
    return name.startsWith('create') ? { addColorStop: call('addColorStop') } : undefined;
  };
  const values: Record<string, unknown> = {};
  const context = new Proxy(values, {
    get: (_, name: string) => values[name] ?? call(name),
    set(_, name: string, value: unknown) {
      if (value === UNKNOWN_COLOR) return true;
      values[name] = value;
      log.push(`${name}=${text(value)}`);
      return true;
    },
  });
  return { context: context as unknown as CanvasRenderingContext2D, log };
}
