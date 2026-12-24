import type { Sport } from './sports';

/** Anything faster is a GPS jump or a vehicle. */
export const MAX_SPEED_KMH: Record<Sport, number> = { walk: 25, run: 35, ride: 100, hike: 25 };

/** Tunable rules for turning raw GPS points into a distance. */
export const TRACK_RULES = {
  /** Points less certain than this are ignored. */
  maxAccuracyMeters: 25,
  /** Movement below this (or below the point's own accuracy) is treated as standing still. */
  minMoveMeters: 8,
  /**
   * After this long in one place, twice the movement is needed to count as walking again.
   * GPS wanders while you stand still. The full distance is still added once you move on.
   */
  restingAfterMs: 20_000,
  restingMoveFactor: 2,
  /** Slower progress than this is GPS drift. */
  minSpeedMetersPerSecond: 0.2,
  /** After this long without any reading the route is broken instead of guessed. */
  maxGapMs: 60_000,
  /** This many believable readings in a new place mean the old place is out of date. */
  pointsToAcceptNewPlace: 3,
};

/**
 * Raise this whenever the rules above or computeTrack change, so that saved
 * distances of old walks are calculated again from their raw points.
 */
export const TRACK_RULES_VERSION = 1;

/** Below this distance a pace would be mostly noise. */
export const MIN_DISTANCE_FOR_PACE_METERS = 50;

/** Readings come every 3 seconds while the app is open. After this long without one, the signal is lost. */
export const GPS_QUIET_MS = 15_000;

export const CLIMB_RULES = {
  averageOverMs: 60_000,
  /** Heights less certain than this are ignored. */
  maxErrorMeters: 10,
  /** A smaller rise does not count. */
  minRiseMeters: 10,
  /** A rise must also be this many times the error that the phone reports. */
  riseFactor: 4,
  /** With fewer usable heights than this share, the climb is unknown. */
  minUsableShare: 0.5,
};

export const PACE_RULES = {
  /** The current pace comes from the readings of this time. */
  windowMs: 30_000,
  minWindowMs: 10_000,
  /** Slower than this is standing. */
  minSpeedMetersPerSecond: 0.5,
};

export const SPLIT_RULES = {
  partMeters: 1000,
  /** From this distance on, parts of 1 km would be a very long list. */
  longFromMeters: 20_000,
  longPartMeters: 5000,
};

export const CHART_RULES = {
  /** Each value is an average of this time. Shorter ones show changes that never happened. */
  windowMs: { walk: 120_000, run: 120_000, ride: 60_000, hike: 120_000 } satisfies Record<Sport, number>,
  everyMs: 15_000,
};
