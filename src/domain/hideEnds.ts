import { metersBetween } from './track';
import type { Place } from './types';

export const HIDE_RULES = {
  /** Nothing closer than this to a start or end is ever shown. */
  minMeters: 200,
  /** The circle is moved by up to this much, so that its centre does not give the place away. */
  shiftMeters: 100,
  /** A start this close to a known place uses the circle of that place. */
  samePlaceMeters: 50,
};

const RADIUS_METERS = HIDE_RULES.minMeters + HIDE_RULES.shiftMeters + HIDE_RULES.samePlaceMeters;
const METERS_PER_DEGREE = 111_195;

/** Kept on the phone only. A new circle for each walk would let people work out the place. */
export interface HiddenPlace {
  place: Place;
  center: Place;
}

/** Metres east and north of an origin. Accurate enough for a few kilometres. */
function offset(from: Place, to: Place) {
  const east = METERS_PER_DEGREE * Math.cos((from.latitude * Math.PI) / 180);
  return {
    x: (to.longitude - from.longitude) * east,
    y: (to.latitude - from.latitude) * METERS_PER_DEGREE,
  };
}

function shifted({ latitude, longitude }: Place, random: () => number): Place {
  const angle = random() * 2 * Math.PI;
  const meters = Math.sqrt(random()) * HIDE_RULES.shiftMeters * 0.99; // Room for rounding.
  const east = METERS_PER_DEGREE * Math.cos((latitude * Math.PI) / 180);
  return {
    latitude: latitude + (meters * Math.sin(angle)) / METERS_PER_DEGREE,
    longitude: longitude + (meters * Math.cos(angle)) / east,
  };
}

/** Circles for the start and end of a walk that have none yet. Save them before sharing. */
export function newHiddenPlaces(
  lines: Place[][],
  known: HiddenPlace[],
  random: () => number = Math.random,
): HiddenPlace[] {
  const points = lines.flat();
  if (points.length === 0) return [];
  const added: HiddenPlace[] = [];
  for (const { latitude, longitude } of [points[0], points[points.length - 1]]) {
    const place = { latitude, longitude };
    const isKnown = [...known, ...added].some(
      (other) => metersBetween(other.place, place) <= HIDE_RULES.samePlaceMeters,
    );
    if (!isKnown) added.push({ place, center: shifted(place, random) });
  }
  return added;
}

/** How close the straight line from a to b comes to the centre. */
function metersToLine(center: Place, a: Place, b: Place): number {
  const p = offset(center, a);
  const q = offset(center, b);
  const [dx, dy] = [q.x - p.x, q.y - p.y];
  const lengthSquared = dx * dx + dy * dy;
  const along = lengthSquared === 0 ? 0 : -(p.x * dx + p.y * dy) / lengthSquared;
  const t = Math.min(1, Math.max(0, along));
  return Math.hypot(p.x + t * dx, p.y + t * dy);
}

/** The parts of a route that may be shown to others. */
export function hideEnds(lines: Place[][], hidden: HiddenPlace[]): Place[][] {
  const isHidden = (a: Place, b: Place) =>
    hidden.some(({ center }) => metersToLine(center, a, b) < RADIUS_METERS);

  const shown: Place[][] = [];
  for (const line of lines) {
    let part: Place[] = [];
    const finish = () => {
      if (part.length > 1) shown.push(part);
      part = [];
    };
    line.forEach((point, i) => {
      if (isHidden(point, point)) return finish();
      if (part.length > 0 && isHidden(line[i - 1], point)) finish();
      part.push({ latitude: point.latitude, longitude: point.longitude });
    });
    finish();
  }
  return shown;
}
