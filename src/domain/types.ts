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
}

/** A stretch of a walk without a pause. `endedAt` is null while it is being recorded. */
export interface Segment {
  startedAt: number;
  endedAt: number | null;
  points: GeoPoint[];
}
