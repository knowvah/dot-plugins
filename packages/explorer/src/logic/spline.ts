/** Reads an edge's `pos`: `s,x,y e,x,y p0 p1 p2 p3 ...`, and more after a `;` if the edge has several curves. */

/** Four control points per segment, as x, y pairs. */
const POINTS_PER_SEGMENT = 3;

function readPoint(text: string): [number, number] | undefined {
  const [x, y] = text.split(',').map((part) => (part.trim() === '' ? NaN : Number(part)));
  return Number.isFinite(x) && Number.isFinite(y) ? [x!, y!] : undefined;
}

/** A straight line in the form of a curve, so that everything can be drawn alike. */
export function straight([x0, y0]: readonly number[], [x1, y1]: readonly number[]): number[] {
  const [dx, dy] = [(x1! - x0!) / 3, (y1! - y0!) / 3];
  return [x0!, y0!, x0! + dx, y0! + dy, x1! - dx, y1! - dy, x1!, y1!];
}

function readCurve(text: string): number[] | undefined {
  const points: [number, number][] = [];
  const tips: Record<string, [number, number]> = {};
  for (const word of text.trim().split(/\s+/)) {
    const mark = /^[se],/.exec(word)?.[0];
    const point = readPoint(mark ? word.slice(mark.length) : word);
    if (!point) return undefined;
    if (mark) tips[mark[0]!] = point;
    else points.push(point);
  }
  if (points.length < POINTS_PER_SEGMENT + 1 || points.length % POINTS_PER_SEGMENT !== 1) return undefined;
  const values: number[] = [];
  if (tips['s']) values.push(...straight(tips['s'], points[0]!));
  for (let i = 0; i + POINTS_PER_SEGMENT < points.length; i += POINTS_PER_SEGMENT) {
    values.push(...points.slice(i, i + POINTS_PER_SEGMENT + 1).flat());
  }
  if (tips['e']) values.push(...straight(points.at(-1)!, tips['e']));
  return values;
}

/** Eight numbers per cubic curve, in points with y up, up to the tips of arrows. Empty unless all of it makes sense. */
export function parseSpline(pos: string): number[] {
  const curves = pos.split(';').map(readCurve);
  return curves.every((curve) => curve !== undefined) ? curves.flat() : [];
}
