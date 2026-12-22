const format = (value: number) => value.toLocaleString('en');

/** The next place in a list of `count`, going round at the ends. -1 means no place yet. */
export function stepTo(current: number, by: 1 | -1, count: number): number {
  if (current < 0) return by === 1 ? 0 : count - 1;
  return (current + by + count) % count;
}

export function countText(count: number, listed: number): string {
  if (count === 0) return 'No matches';
  const matches = count === 1 ? '1 match' : `${format(count)} matches`;
  return listed < count ? `${matches}, first ${format(listed)} listed` : matches;
}

export const placeText = (place: number, count: number): string => `${format(place + 1)} of ${format(count)}`;
