import { computeTrack } from '../track';
import type { GeoPoint } from '../types';
import { at, driftingError } from './helpers';

/** Walks north for the given minutes, with a height reading every 3 seconds. */
const hike = (minutes: number, height: (minute: number) => number | null, accuracy: number | null = 3, start = 0): GeoPoint[] =>
  Array.from({ length: minutes * 20 }, (_, i) => ({
    ...at(start + i * 3, i * 4.2),
    altitude: height(i / 20),
    altitudeAccuracy: accuracy,
  }));
const climbOf = (...stretches: GeoPoint[][]) =>
  computeTrack({
    sport: 'hike',
    segments: stretches.map((points) => ({ startedAt: points[0].time, endedAt: points.at(-1)!.time, points })),
  }).climbMeters;
const upAndDown = (top: number, minutes: number) => (minute: number) => top * Math.sin((Math.PI * minute) / minutes);

test('measures a hill up, and nothing on the way down', () => {
  expect(climbOf(hike(60, upAndDown(100, 60)))).toBeCloseTo(100, -1);
  expect(climbOf(hike(60, (minute) => 300 - 5 * minute))).toBe(0);
});

test('a flat hour never shows more than 50 m, however uncertain the phone is', () => {
  for (const error of [3, 5, 8]) {
    for (let seed = 1; seed <= 60; seed++) {
      const noise = driftingError(seed * 7919, error);
      expect(climbOf(hike(60, () => 50 + noise(), error))).toBeLessThanOrEqual(50);
    }
  }
});

test('a noisy 100 m hill is still about 100 m', () => {
  for (const error of [3, 5, 8]) {
    const climbs = Array.from({ length: 40 }, (_, seed) => {
      const noise = driftingError((seed + 1) * 7919, error);
      return climbOf(hike(60, (minute) => upAndDown(100, 60)(minute) + noise(), error))!;
    });
    const average = climbs.reduce((sum, climb) => sum + climb, 0) / climbs.length;
    expect(average).toBeGreaterThan(85);
    expect(average).toBeLessThan(115);
  }
});

test('is unknown without heights, with poor ones, and in the first minute', () => {
  expect(climbOf(hike(60, () => null, null))).toBeNull();
  expect(climbOf(hike(60, upAndDown(100, 60), null))).toBeNull();
  expect(climbOf(hike(60, upAndDown(100, 60), 11))).toBeNull();
  expect(climbOf(hike(1, () => 50))).toBeNull();
});

test('is unknown when most of the way has no height', () => {
  expect(climbOf(hike(10, upAndDown(60, 20)), hike(30, () => null, null, 1000))).toBeNull();
});

test('a lift taken during a pause does not count', () => {
  expect(climbOf(hike(10, () => 50), hike(10, () => 250, 3, 3000))).toBe(0);
});
