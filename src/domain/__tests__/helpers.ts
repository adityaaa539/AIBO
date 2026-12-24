import type { GeoPoint } from '../types';

const METERS_PER_DEGREE = 111_195;
const ORIGIN = { latitude: 52, longitude: 13 };

/** Builds a point from metres north and east of a fixed origin. */
export function at(seconds: number, north: number, east = 0, accuracy: number | null = 5): GeoPoint {
  return {
    time: seconds * 1000,
    latitude: ORIGIN.latitude + north / METERS_PER_DEGREE,
    longitude:
      ORIGIN.longitude + east / (METERS_PER_DEGREE * Math.cos((ORIGIN.latitude * Math.PI) / 180)),
    accuracy,
    altitude: null,
    altitudeAccuracy: null,
    speed: null,
  };
}

/** Repeatable random numbers with a normal distribution. */
export function gaussian(seed: number): () => number {
  let state = seed;
  const uniform = () => {
    state = (state * 1664525 + 1013904223) % 4294967296;
    return (state + 1) / 4294967297;
  };
  return () => Math.sqrt(-2 * Math.log(uniform())) * Math.cos(2 * Math.PI * uniform());
}

/** GPS error drifts slowly instead of jumping about, so each error follows from the last. */
export function driftingError(seed: number, sigmaMeters: number): () => number {
  const next = gaussian(seed);
  let error = 0;
  return () => {
    error = 0.95 * error + Math.sqrt(1 - 0.95 ** 2) * sigmaMeters * next();
    return error;
  };
}
