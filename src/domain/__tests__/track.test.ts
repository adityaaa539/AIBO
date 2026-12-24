import type { Sport } from '../sports';
import { computeTrack as compute, createTracker, currentPace } from '../track';
import type { GeoPoint, Segment } from '../types';
import { at, driftingError, gaussian } from './helpers';

const segment = (points: GeoPoint[]): Segment => ({
  startedAt: points[0]?.time ?? 0,
  endedAt: points.at(-1)?.time ?? 0,
  points,
});
const computeTrack = (segments: Segment[], sport: Sport = 'walk') => compute({ sport, segments });
const distanceOf = (points: GeoPoint[], sport?: Sport) => computeTrack([segment(points)], sport).distanceMeters;

/** Walks north at 1.4 m/s with a reading every 3 seconds. */
const walk = (fromSecond: number, count: number, startNorth = 0) =>
  Array.from({ length: count }, (_, i) => at(fromSecond + i * 3, startNorth + i * 4.2));

describe('computeTrack', () => {
  test('a walk without points has no distance and no line', () => {
    expect(computeTrack([segment([])])).toMatchObject({ distanceMeters: 0, lines: [], climbMeters: null });
  });

  test('measures a straight walk', () => {
    expect(distanceOf(walk(0, 101))).toBeCloseTo(420, -1);
  });

  test('ignores points with accuracy worse than 25 m', () => {
    const points = walk(0, 21);
    points.splice(10, 0, at(28, 40, 60, 26));
    expect(distanceOf(points)).toBeCloseTo(distanceOf(walk(0, 21)), 5);
  });

  test('ignores points whose accuracy is unknown', () => {
    expect(distanceOf([at(0, 0), at(30, 40, 0, null)])).toBe(0);
  });

  test('ignores a jump faster than 25 km/h', () => {
    const points = walk(0, 21);
    points.splice(10, 0, at(28, 40, 300));
    expect(distanceOf(points)).toBeCloseTo(distanceOf(walk(0, 21)), 5);
  });

  test('keeps a fast jog of 15 km/h', () => {
    const jog = Array.from({ length: 41 }, (_, i) => at(i * 3, i * 12.5));
    expect(distanceOf(jog)).toBeCloseTo(500, -1);
  });

  test('recovers when the first reading was in the wrong place', () => {
    const { distanceMeters, lines } = computeTrack([segment([at(0, 0, 900), ...walk(3, 51)])]);
    expect(distanceMeters).toBeGreaterThan(190);
    expect(distanceMeters).toBeLessThan(215);
    expect(lines).toHaveLength(1);
  });

  test('adds no distance for a bus ride in the middle', () => {
    const bus = Array.from({ length: 40 }, (_, i) => at(63 + i * 3, 84 + i * 36));
    const after = walk(183, 21, 84 + 40 * 36);
    const { distanceMeters, lines } = computeTrack([segment([...walk(0, 21), ...bus, ...after])]);
    expect(distanceMeters).toBeLessThan(175);
    expect(distanceMeters).toBeGreaterThan(145);
    expect(lines).toHaveLength(2);
  });

  test('adds almost nothing while standing still for 20 minutes', () => {
    for (const seed of [1, 2, 3, 4, 5]) {
      const north = driftingError(seed, 4);
      const east = driftingError(seed + 100, 4);
      const still = Array.from({ length: 400 }, (_, i) => at(i * 3, north(), east(), 8));
      expect(distanceOf(still)).toBeLessThan(40);
    }
  });

  test('stays within 5% on a noisy 2 km loop', () => {
    for (const seed of [1, 2, 3, 4, 5]) {
      const north = driftingError(seed, 2);
      const east = driftingError(seed + 100, 2);
      const loop = Array.from({ length: 477 }, (_, i) => {
        const along = i * 4.2;
        const [n, e] =
          along < 500 ? [along, 0]
          : along < 1000 ? [500, along - 500]
          : along < 1500 ? [1500 - along, 500]
          : [0, 2000 - along];
        return at(i * 3, n + north(), e + east(), 5);
      });
      const distance = distanceOf(loop);
      expect(distance).toBeGreaterThan(1900);
      expect(distance).toBeLessThan(2100);
    }
  });

  test('adds no distance across a pause', () => {
    const before = segment(walk(0, 21));
    const after = segment(walk(600, 21, 500));
    const result = computeTrack([before, after]);
    expect(result.distanceMeters).toBeCloseTo(2 * distanceOf(walk(0, 21)), 0);
    expect(result.lines).toHaveLength(2);
  });

  test('does not guess a stretch without any readings', () => {
    const { distanceMeters, lines } = computeTrack([
      segment([...walk(0, 21), ...walk(360, 21, 400)]),
    ]);
    expect(distanceMeters).toBeCloseTo(2 * distanceOf(walk(0, 21)), 0);
    expect(lines).toHaveLength(2);
  });

  test('gives the same result when readings arrive late and twice', () => {
    const points = walk(0, 41);
    const shuffled = [...points.slice(20), ...points.slice(0, 25)];
    expect(distanceOf(shuffled)).toBe(distanceOf(points));
  });
});

/** Straight on, with a reading every 3 seconds. */
const atKmh = (kmh: number, count = 101) =>
  Array.from({ length: count }, (_, i) => at(i * 3, (i * 3 * kmh) / 3.6));

describe('each sport has its own speed limit', () => {
  test.each([
    ['walk', 24, 26],
    ['run', 34, 36],
    ['ride', 98, 102],
    ['hike', 24, 26],
  ] as const)('%s: %d km/h counts and %d km/h does not', (sport, possible, impossible) => {
    const meters = (300 * possible) / 3.6;
    expect(distanceOf(atKmh(possible), sport) / meters).toBeCloseTo(1, 1);
    expect(distanceOf(atKmh(impossible), sport)).toBe(0);
  });

  test('a noisy ride at 30 km/h is within 3%', () => {
    for (const seed of [1, 2, 3, 4, 5]) {
      const north = driftingError(seed, 4);
      const east = driftingError(seed + 100, 4);
      const ride = atKmh(30, 1201).map(({ time }, i) => at(time / 1000, i * 25 + north(), east(), 8));
      expect(distanceOf(ride, 'ride') / 30_000).toBeGreaterThan(0.97);
      expect(distanceOf(ride, 'ride') / 30_000).toBeLessThan(1.03);
    }
  });
});

describe('current pace', () => {
  const paceAfter = (points: GeoPoint[], sport: Sport = 'walk') => currentPace(computeTrack([segment(points)], sport));

  test('follows a change of speed within half a minute', () => {
    const slow = atKmh(5, 101);
    const north = (300 * 5) / 3.6;
    const fast = Array.from({ length: 11 }, (_, i) => at(303 + i * 3, north + (i + 1) * 3 * 3));
    expect(paceAfter(slow)).toBeCloseTo(720, -2);
    expect(paceAfter([...slow, ...fast]) ?? 0).toBeCloseTo(333, -2);
  });

  test('is right for a ride', () => {
    expect(3600 / paceAfter(atKmh(30), 'ride')!).toBeCloseTo(30, 0);
  });

  test('is unknown at the start, when standing and just after a silence', () => {
    expect(paceAfter(atKmh(5, 3))).toBeNull();
    expect(paceAfter([...atKmh(5, 41), ...Array.from({ length: 20 }, (_, i) => at(123 + i * 3, 167))])).toBeNull();
    expect(paceAfter([...atKmh(5, 41), at(300, 420), at(303, 424)])).toBeNull();
  });

  test('stays near the truth with GPS noise', () => {
    for (const seed of [1, 2, 3, 4, 5]) {
      const north = driftingError(seed, 3);
      const points = atKmh(5, 101).map((point, i) => ({ ...point, ...at(i * 3, i * 4.2 + north(), 0, 6) }));
      expect(3600 / paceAfter(points)!).toBeGreaterThan(4);
      expect(3600 / paceAfter(points)!).toBeLessThan(6);
    }
  });
});

describe('adding points one at a time', () => {
  /** Two hours with noise, jumps, bad readings, a silence and a pause. */
  const messy = (seed: number): Segment[] => {
    const next = gaussian(seed);
    const north = driftingError(seed + 1, 5);
    const points = Array.from({ length: 2400 }, (_, i) => {
      const jump = next() > 2.5 ? 400 : 0;
      return at(i * 3 + (i > 900 ? 200 : 0), i * 4.2 + north(), jump, 5 + 6 * Math.abs(next()));
    });
    return [segment(points.slice(0, 1500)), segment(points.slice(1500))];
  };

  test('gives the same track as calculating everything at the end', () => {
    for (const sport of ['walk', 'ride'] as const) {
      for (const seed of [1, 2, 3]) {
        const segments = messy(seed);
        const tracker = createTracker(sport);
        segments[0].points.forEach(tracker.add);
        tracker.pause();
        segments[1].points.forEach(tracker.add);
        expect(tracker.getTrack()).toEqual(computeTrack(segments, sport));
      }
    }
  });

  test('has the unfinished line in it, and does not change a track that was handed out', () => {
    const tracker = createTracker('walk');
    for (const point of walk(0, 11)) tracker.add(point);
    const early = tracker.getTrack();
    const lengthThen = early.lines[0].length;
    for (const point of walk(33, 11, 46.2)) tracker.add(point);
    expect(early.lines[0]).toHaveLength(lengthThen);
    expect(tracker.getTrack().lines[0].length).toBeGreaterThan(lengthThen);
  });

  test('keeps the same lines while nothing is added to them, so the map is not drawn again', () => {
    const tracker = createTracker('walk');
    for (const point of walk(0, 11)) tracker.add(point);
    const { lines } = tracker.getTrack();
    tracker.add(at(31, 43));
    expect(tracker.getTrack().lines).toBe(lines);
  });
});
