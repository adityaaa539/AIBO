import type { Sport } from './sports';

export interface Place {
  latitude: number;
  longitude: number;
}

/** One raw GPS reading, stored exactly as the phone reported it. */
export interface GeoPoint extends Place {
  /** Milliseconds since 1970. */
  time: number;
  /** Radius of uncertainty in metres, or null when the phone did not say. */
  accuracy: number | null;
  /** Metres above the WGS 84 ellipsoid. That can differ from the height above sea level by tens of metres. */
  altitude?: number | null;
  /** Vertical uncertainty in metres. */
  altitudeAccuracy?: number | null;
  /** Metres per second, measured by the phone. 0 can also mean that it did not know. */
  speed?: number | null;
}

/** A stretch of an activity without a pause. `endedAt` is null while it is being recorded. */
export interface Segment {
  startedAt: number;
  endedAt: number | null;
  points: GeoPoint[];
}

export interface Recording {
  sport: Sport;
  segments: Segment[];
}
