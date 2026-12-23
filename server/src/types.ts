export type LngLat = [longitude: number, latitude: number];

/** What the map says about one loop. Shares go from 0 to 1. */
export interface MeasuredLoop {
  line: LngLat[];
  distanceMeters: number;
  /** Null when the map data could not be loaded. That is not the same as 0. */
  surroundings: Surroundings | null;
}

export interface Surroundings {
  /** Beside parks, woods or water. */
  green: number;
  mainRoad: number;
  lit: number;
  unlit: number;
  /** Streets where OpenStreetMap says nothing about lighting. */
  lightingUnknown: number;
  /** Green and not mapped as lit. */
  greenNotLit: number;
}

export type Lighting = 'lit' | 'unlit' | 'unknown';

/** Streets and green areas around the loops, taken from OpenStreetMap. */
export interface AreaMap {
  streets: { line: LngLat[]; main: boolean; lighting: Lighting }[];
  /** Outer ring first, then holes. */
  green: LngLat[][][];
}

export type Problem =
  | 'invalid-request'
  | 'no-street-nearby'
  | 'no-loops'
  | 'busy'
  | 'daily-limit'
  | 'unavailable';

export class ServiceError extends Error {
  constructor(readonly problem: Problem) {
    super(problem);
  }
}
