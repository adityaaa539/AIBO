import { MAX_SPEED_KMH, TRACK_RULES as rules } from './config';
import type { GeoPoint, Place, Recording } from './types';

export interface Track {
  distanceMeters: number;
  /** Separate lines to draw. There is a break at every pause and gap. */
  lines: GeoPoint[][];
}

const EARTH_RADIUS_METERS = 6_371_000;
const toRadians = (degrees: number) => (degrees * Math.PI) / 180;

export function metersBetween(a: Place, b: Place): number {
  const dLat = toRadians(b.latitude - a.latitude);
  const dLon = toRadians(b.longitude - a.longitude);
  const h =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRadians(a.latitude)) * Math.cos(toRadians(b.latitude)) * Math.sin(dLon / 2) ** 2;
  return 2 * EARTH_RADIUS_METERS * Math.asin(Math.min(1, Math.sqrt(h)));
}

const speedBetween = (a: GeoPoint, b: GeoPoint) =>
  metersBetween(a, b) / ((b.time - a.time) / 1000);

/** Sorted by time, with repeated readings removed. */
function inOrder(points: GeoPoint[]): GeoPoint[] {
  const sorted = [...points].sort((a, b) => a.time - b.time);
  return sorted.filter((point, i) => i === 0 || point.time !== sorted[i - 1].time);
}

export function computeTrack({ sport, segments }: Recording): Track {
  const maxSpeed = MAX_SPEED_KMH[sport] / 3.6;
  const lines: GeoPoint[][] = [];
  let distanceMeters = 0;

  for (const segment of segments) {
    let line: GeoPoint[] = [];
    /** The place distance is measured from. It only moves on real movement. */
    let anchor: GeoPoint | null = null;
    let lastGood: GeoPoint | null = null;
    let lastRaw: GeoPoint | null = null;
    let elsewhere: { point: GeoPoint; count: number } | null = null;

    const restartAt = (point: GeoPoint | null) => {
      if (line.length > 1) lines.push(line);
      line = point ? [point] : [];
      anchor = lastGood = point;
      elsewhere = null;
    };

    for (const point of inOrder(segment.points)) {
      if (lastRaw && point.time - lastRaw.time > rules.maxGapMs) restartAt(null);
      lastRaw = point;

      if (point.accuracy === null || point.accuracy > rules.maxAccuracyMeters) continue;
      // TypeScript cannot see that restartAt changes these.
      const from = anchor as GeoPoint | null;
      const previous = lastGood as GeoPoint | null;
      if (!from || !previous) {
        restartAt(point);
        continue;
      }

      if (speedBetween(previous, point) > maxSpeed) {
        const other = elsewhere as { point: GeoPoint; count: number } | null;
        const agrees = other !== null && speedBetween(other.point, point) <= maxSpeed;
        const count = agrees ? other.count + 1 : 1;
        elsewhere = { point, count };
        if (count >= rules.pointsToAcceptNewPlace) restartAt(point);
        continue;
      }
      elsewhere = null;
      lastGood = point;

      const moved = metersBetween(from, point);
      const resting = point.time - from.time > rules.restingAfterMs;
      const needed =
        Math.max(rules.minMoveMeters, point.accuracy) * (resting ? rules.restingMoveFactor : 1);
      if (moved < needed) continue;
      if (speedBetween(from, point) >= rules.minSpeedMetersPerSecond) {
        distanceMeters += moved;
        line.push(point);
      }
      anchor = point;
    }
    restartAt(null);
  }

  return { distanceMeters, lines };
}
