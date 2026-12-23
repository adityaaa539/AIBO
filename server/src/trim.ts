import type { LngLat } from './types.js';

const isSamePlace = (a: LngLat | undefined, b: LngLat) => a?.[0] === b[0] && a?.[1] === b[1];

/** Loops from the service often go into a street and straight back out. This cuts such stretches. */
export function withoutDeadEnds(line: LngLat[]): LngLat[] {
  const kept: LngLat[] = [];
  for (const point of line) {
    if (isSamePlace(kept.at(-1), point)) continue;
    if (isSamePlace(kept.at(-2), point)) kept.pop();
    else kept.push(point);
  }
  return kept;
}

export function lengthOf(line: LngLat[]): number {
  const metersPerDegree = 111_195;
  let total = 0;
  for (let i = 1; i < line.length; i++) {
    const [[lon1, lat1], [lon2, lat2]] = [line[i - 1], line[i]];
    const east = (lon2 - lon1) * Math.cos((((lat1 + lat2) / 2) * Math.PI) / 180);
    total += Math.hypot(east, lat2 - lat1) * metersPerDegree;
  }
  return total;
}
