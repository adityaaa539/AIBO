import type { AreaMap, LngLat } from '../src/types.js';

/** A point given in metres east and north of a corner near the equator. */
export const at = (east: number, north: number): LngLat => [east / 111_320, north / 110_574];

export const line = (...points: [number, number][]): LngLat[] => points.map(([e, n]) => at(e, n));

export const square = (east: number, north: number, size: number): LngLat[] =>
  line([east, north], [east + size, north], [east + size, north + size], [east, north + size], [east, north]);

export const emptyMap: AreaMap = { streets: [], green: [] };
