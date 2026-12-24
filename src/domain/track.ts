import { createClimbMeter } from './climb';
import { MAX_SPEED_KMH, PACE_RULES, TRACK_RULES as rules } from './config';
import type { Sport } from './sports';
import type { GeoPoint, Place, Recording } from './types';

export interface Track {
  distanceMeters: number;
  /** Separate lines to draw. There is a break at every pause and gap. */
  lines: GeoPoint[][];
  /** Null when it is unknown. */
  climbMeters: number | null;
  /** Distance over the last moments, for the current pace. */
  recent: { time: number; meters: number }[];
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

/** Follows a recording point by point. Points must come in order of time. */
export interface Tracker {
  add(point: GeoPoint): void;
  /** Nothing is measured from here to the next point. */
  pause(): void;
  getTrack(): Track;
}

/** Hears what the tracker makes of a recording. */
export interface TrackListener {
  /** The next reading does not follow on from the last one. */
  onBreak(): void;
  /** A reading that is good enough. */
  onReading(point: GeoPoint): void;
  /** A movement that counts for the distance. */
  onMove(from: GeoPoint, to: GeoPoint, meters: number): void;
}

export function createTracker(sport: Sport, listener?: TrackListener): Tracker {
  const maxSpeed = MAX_SPEED_KMH[sport] / 3.6;
  let distanceMeters = 0;
  let recent: Track['recent'] = [];
  const climb = createClimbMeter();
  const finished: GeoPoint[][] = [];
  let line: GeoPoint[] = [];
  /** Built when needed, and kept while no line changes. */
  let shown: GeoPoint[][] | null = null;
  /** The place distance is measured from. It only moves on real movement. */
  let anchor: GeoPoint | null = null;
  let lastGood: GeoPoint | null = null;
  let lastRaw: GeoPoint | null = null;
  let elsewhere: { point: GeoPoint; count: number } | null = null;

  const restartAt = (point: GeoPoint | null) => {
    if (line.length > 1) finished.push(line);
    line = point ? [point] : [];
    anchor = lastGood = point;
    elsewhere = null;
    recent = [];
    climb.pause();
    listener?.onBreak();
    if (point) follow(point);
  };
  /** Counts every accepted reading, also the ones that are too close to move the anchor. */
  const follow = (point: GeoPoint) => {
    const meters = distanceMeters + (anchor ? metersBetween(anchor, point) : 0);
    recent = [...recent, { time: point.time, meters }].filter(
      ({ time }) => point.time - time <= PACE_RULES.windowMs,
    );
    climb.add(point);
    listener?.onReading(point);
  };

  return {
    add(point) {
      if (lastRaw && point.time - lastRaw.time > rules.maxGapMs) restartAt(null);
      lastRaw = point;

      if (point.accuracy === null || point.accuracy > rules.maxAccuracyMeters) return;
      if (!anchor || !lastGood) return restartAt(point);

      if (speedBetween(lastGood, point) > maxSpeed) {
        const agrees = elsewhere !== null && speedBetween(elsewhere.point, point) <= maxSpeed;
        const count = agrees && elsewhere ? elsewhere.count + 1 : 1;
        elsewhere = { point, count };
        if (count >= rules.pointsToAcceptNewPlace) restartAt(point);
        return;
      }
      elsewhere = null;
      lastGood = point;

      const moved = metersBetween(anchor, point);
      const resting = point.time - anchor.time > rules.restingAfterMs;
      const needed =
        Math.max(rules.minMoveMeters, point.accuracy) * (resting ? rules.restingMoveFactor : 1);
      if (moved >= needed) {
        if (speedBetween(anchor, point) >= rules.minSpeedMetersPerSecond) {
          distanceMeters += moved;
          listener?.onMove(anchor, point, moved);
          line.push(point);
          shown = null;
        }
        anchor = point;
      }
      follow(point);
    },

    pause() {
      restartAt(null);
      lastRaw = null;
    },

    getTrack() {
      shown ??= line.length > 1 ? [...finished, [...line]] : [...finished];
      return { distanceMeters, lines: shown, climbMeters: climb.getMeters(), recent };
    },
  };
}

/** A tracker that has seen the whole recording and can go on from there. */
export function trackRecording({ sport, segments }: Recording, listener?: TrackListener): Tracker {
  const tracker = createTracker(sport, listener);
  segments.forEach(({ points }, i) => {
    if (i > 0) tracker.pause();
    inOrder(points).forEach(tracker.add);
  });
  return tracker;
}

export const computeTrack = (recording: Recording): Track => trackRecording(recording).getTrack();

/** In seconds per kilometre. Null when standing, or with too few readings. */
export function currentPace({ recent }: Track): number | null {
  if (recent.length === 0) return null;
  const [first, last] = [recent[0], recent[recent.length - 1]];
  const seconds = (last.time - first.time) / 1000;
  const meters = last.meters - first.meters;
  if (seconds < PACE_RULES.minWindowMs / 1000 || meters < seconds * PACE_RULES.minSpeedMetersPerSecond) return null;
  return (seconds / meters) * 1000;
}
