import { prepareShare } from '../share';
import { metersBetween } from '../track';
import type { GeoPoint } from '../types';
import { at } from './helpers';

const START = new Date(2026, 11, 23, 23, 50).getTime();
/** Walking north at 1.4 m/s with a reading every 10 s. */
const readings = (meters: number, accuracy = 5): GeoPoint[] =>
  Array.from({ length: Math.floor(meters / 14) + 1 }, (_, i) => {
    const point = at(0, i * 14, 0, accuracy);
    return { ...point, time: START + i * 10_000 };
  });
const walkOf = (points: GeoPoint[]) => {
  const endedAt = points[points.length - 1].time;
  return { sport: 'walk' as const, startedAt: START, endedAt, segments: [{ startedAt: START, endedAt, points }] };
};

test('shares the day, rounded numbers and the middle of the route', () => {
  const points = readings(3000);
  const { route, newPlaces } = prepareShare(walkOf(points), []);
  expect(route.walkedOn).toBe('2026-12-23');
  expect(route.distanceMeters).toBe(3000);
  expect(route.durationSeconds).toBe(36 * 60);
  expect(newPlaces).toHaveLength(2);
  const shown = route.lines.flat();
  expect(shown.length).toBeGreaterThan(100);
  for (const place of shown) {
    expect(metersBetween(place, points[0])).toBeGreaterThan(199);
    expect(metersBetween(place, points[points.length - 1])).toBeGreaterThan(199);
  }
});

test('contains nothing but the listed fields', () => {
  const { route } = prepareShare(walkOf(readings(3000)), []);
  expect(Object.keys(route).sort()).toEqual(['distanceMeters', 'durationSeconds', 'lines', 'sport', 'walkedOn']);
  expect(Object.keys(route.lines[0][0]).sort()).toEqual(['latitude', 'longitude']);
  // About one metre. More would be noise.
  expect(String(route.lines[0][0].latitude).split('.')[1].length).toBeLessThanOrEqual(5);
});

test('a short walk shares its numbers only', () => {
  const { route } = prepareShare(walkOf(readings(500)), []);
  expect(route).toMatchObject({ distanceMeters: 500, lines: [] });
});

test('hides where the walk really began, also when the signal broke off at first', () => {
  const home = { ...at(0, 0), time: START };
  // No reading for two minutes, then a route that returns past the first place.
  const rest = [...readings(2000)].map((p, i) => ({ ...at(0, 600 - i * 14, 40), time: p.time + 120_000 }));
  const { route } = prepareShare(walkOf([home, ...rest]), []);
  expect(route.lines.length).toBeGreaterThan(0);
  for (const place of route.lines.flat()) expect(metersBetween(place, home)).toBeGreaterThan(199);
});

test('also hides places known from earlier walks', () => {
  const middle = at(0, 1500);
  const { route } = prepareShare(walkOf(readings(3000)), [{ place: middle, center: middle }]);
  expect(route.lines).toHaveLength(2);
  for (const place of route.lines.flat()) expect(metersBetween(place, middle)).toBeGreaterThan(300);
});

test('a very long route stays small enough for the server', () => {
  const { route } = prepareShare(walkOf(readings(250_000)), []);
  const size = JSON.stringify(route.lines.map((l) => l.map((p) => [p.longitude, p.latitude]))).length;
  expect(size).toBeLessThan(200_000);
  expect(route.lines.flat().length).toBeGreaterThan(3000);
});
