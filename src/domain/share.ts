import { localDate } from './calendar';
import { TRACK_RULES } from './config';
import { hideEnds, newHiddenPlaces, type HiddenPlace } from './hideEnds';
import { activeDurationMs } from './metrics';
import { computeTrack } from './track';
import type { Place, Segment } from './types';

/** Everything others get to know about a walk. */
export interface SharedRoute {
  /** A date without a time of day. */
  walkedOn: string;
  distanceMeters: number;
  durationSeconds: number;
  lines: Place[][];
}

/** Keeps very long routes below the size limit of the server. */
const MAX_POINTS = 8000;

function thinOut(lines: Place[][]): Place[][] {
  const step = Math.ceil(lines.flat().length / MAX_POINTS);
  return step <= 1 ? lines : lines.map((line) => line.filter((_, i) => i % step === 0 || i === line.length - 1));
}

const roundTo = (value: number, step: number) => Math.round(value / step) * step;
/** Five decimals are about one metre. */
const rounded = ({ latitude, longitude }: Place): Place => ({
  latitude: Number(latitude.toFixed(5)),
  longitude: Number(longitude.toFixed(5)),
});

/**
 * Turns a walk into what may be shared. Save `newPlaces` before sending the route, so that the
 * next walk from the same place is cut at the same circle.
 */
export function prepareShare(
  walk: { startedAt: number; endedAt: number; segments: Segment[] },
  known: HiddenPlace[],
  random?: () => number,
): { route: SharedRoute; newPlaces: HiddenPlace[] } {
  const { distanceMeters, lines } = computeTrack(walk.segments);
  // The drawn route can begin later than the walk, so the ends come from the readings.
  const readings = walk.segments.map(({ points }) =>
    points.filter(({ accuracy }) => accuracy !== null && accuracy <= TRACK_RULES.maxAccuracyMeters),
  );
  const newPlaces = newHiddenPlaces(readings, known, random);
  return {
    route: {
      walkedOn: localDate(walk.startedAt),
      // Exact numbers would tell how much was cut off.
      distanceMeters: roundTo(distanceMeters, 100),
      durationSeconds: roundTo(activeDurationMs(walk.segments, walk.endedAt) / 1000, 60),
      lines: thinOut(hideEnds(lines, [...known, ...newPlaces])).map((line) => line.map(rounded)),
    },
    newPlaces,
  };
}
