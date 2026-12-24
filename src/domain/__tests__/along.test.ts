import { chartSamples, readAlong, splitsOf } from '../along';
import type { Sport } from '../sports';
import { computeTrack } from '../track';
import type { GeoPoint, Recording } from '../types';

import { at, driftingError } from './helpers';

type Activity = Recording & { endedAt: number };
/** Steady movement north, a reading every 3 s. */
const line = (from: number, to: number, startMeters: number, metersPerSecond: number): GeoPoint[] =>
  Array.from({ length: Math.floor((to - from) / 3) + 1 }, (_, i) => at(from + i * 3, startMeters + i * 3 * metersPerSecond));
const activity = (sport: Sport, ...parts: GeoPoint[][]): Activity => {
  const segments = parts.map((points) => ({ startedAt: points[0].time, endedAt: points[points.length - 1].time, points }));
  return { sport, segments, endedAt: segments[segments.length - 1].endedAt };
};
const sum = (values: number[]) => values.reduce((total, value) => total + value, 0);

describe('splits', () => {
  test('give the time for each kilometre and the rest', () => {
    // 2 km at 2 m/s, then 500 m at 1 m/s.
    const splits = splitsOf(readAlong(activity('run', [...line(0, 999, 0, 2), ...line(1002, 1500, 2000, 1)])));
    expect(splits.map(({ meters }) => Math.round(meters))).toEqual([1000, 1000, 498]);
    expect(splits.map(({ isWhole }) => isWhole)).toEqual([true, true, false]);
    expect(splits[0].durationMs / 1000).toBeCloseTo(500, -1);
    expect(splits[1].durationMs / 1000).toBeCloseTo(500, -1);
    expect(splits[2].durationMs / 1000).toBeCloseTo(500, -1);
  });

  test('together are the whole distance and time, also with pauses, a lost signal and a rest', () => {
    const walk = activity(
      'walk',
      line(0, 900, 0, 1.5),
      [...line(1500, 2100, 1350, 1.5), ...line(2400, 3000, 2600, 1.5)],
      [...line(5000, 5300, 3500, 0), ...line(5303, 6000, 3500, 1.5)],
    );
    const splits = splitsOf(readAlong(walk));
    expect(sum(splits.map(({ meters }) => meters))).toBeCloseTo(computeTrack(walk).distanceMeters, 6);
    expect(sum(splits.map(({ durationMs }) => durationMs))).toBeCloseTo(sum(walk.segments.map((s) => s.endedAt! - s.startedAt)), 3);
    expect(splits.every(({ durationMs }) => durationMs > 0)).toBe(true);
  });

  test('a pause does not count, wherever it falls', () => {
    const splits = splitsOf(readAlong(activity('walk', line(0, 498, 0, 2), line(5000, 5600, 996, 2))));
    expect(splits[0].durationMs / 1000).toBeCloseTo(500, -1);
  });

  test('long activities get parts of 5 km', () => {
    const splits = splitsOf(readAlong(activity('ride', line(0, 3000, 0, 8))));
    expect(splits.map(({ meters }) => Math.round(meters / 100))).toEqual([50, 50, 50, 50, 40]);
  });

  test('nothing without distance', () => {
    expect(splitsOf(readAlong(activity('walk', [at(0, 0), at(3, 0)])))).toEqual([]);
    expect(splitsOf(readAlong({ sport: 'walk', segments: [], endedAt: 0 }))).toEqual([]);
  });
});

describe('chart', () => {
  test('follows changes of speed', () => {
    const { samples } = chartSamples(readAlong(activity('run', [...line(0, 897, 0, 2), ...line(900, 1800, 1800, 4)])));
    const speeds = samples.map(({ metersPerSecond }) => metersPerSecond);
    expect(speeds[2]).toBeCloseTo(2, 1);
    expect(speeds[speeds.length - 3]).toBeCloseTo(4, 1);
    expect(samples[0].meters).toBeLessThan(50);
    expect(samples[samples.length - 1].meters).toBeCloseTo(5400, -2);
  });

  test('has a break at pauses and where the signal was lost, and says where it was', () => {
    const { samples } = chartSamples(
      readAlong(activity('walk', [...line(0, 300, 0, 1.5), ...line(600, 900, 900, 1.5)], line(2000, 2300, 1350, 1.5))),
    );
    expect(new Set(samples.map(({ stretch }) => stretch)).size).toBe(3);
    for (const { time, place } of samples) expect(Math.abs(place.time - time)).toBeLessThanOrEqual(3000);
  });

  test.each<[Sport, number]>([
    ['walk', 1.4],
    ['run', 3],
    ['ride', 6],
  ])('a steady %s looks steady, although GPS does not', (sport, speed) => {
    for (let seed = 1; seed <= 10; seed++) {
      const [north, east] = [driftingError(seed, 3), driftingError(seed + 100, 3)];
      const points = Array.from({ length: 1201 }, (_, i) => at(i * 3, i * 3 * speed + north(), east()));
      const recording = activity(sport, points);
      const average = computeTrack(recording).distanceMeters / 3600;
      for (const { metersPerSecond } of chartSamples(readAlong(recording)).samples) {
        expect(Math.abs(metersPerSecond / average - 1)).toBeLessThan(0.15);
      }
    }
  });

  test('shows height from the start, averaged', () => {
    const up = line(0, 1200, 0, 1).map((p, i) => ({ ...p, altitude: 200 + i / 4 + (i % 2 ? 3 : -3), altitudeAccuracy: 4 }));
    const { samples } = chartSamples(readAlong(activity('hike', up)));
    expect(samples[0].height).toBe(0);
    expect(samples[samples.length - 1].height).toBeGreaterThan(85);
    const heights = samples.map(({ height }) => height!);
    expect(heights.every((height, i) => i === 0 || height >= heights[i - 1] - 0.5)).toBe(true);
  });

  test('has no height when the phone mostly did not know it', () => {
    const points = line(0, 1200, 0, 1).map((p, i) => ({ ...p, altitude: 200, altitudeAccuracy: i % 3 ? 40 : 4 }));
    expect(chartSamples(readAlong(activity('hike', points))).samples.every(({ height }) => height === null)).toBe(true);
  });

  test('is empty for a very short activity', () => {
    expect(chartSamples(readAlong(activity('walk', line(0, 200, 0, 1.5)))).samples).toEqual([]);
  });
});
