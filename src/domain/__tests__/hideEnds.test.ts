import { hideEnds, HIDE_RULES, newHiddenPlaces } from '../hideEnds';
import { metersBetween } from '../track';
import type { Place } from '../types';
import { at } from './helpers';

const always = (value: number) => () => value;
/** A straight walk north with a point every 10 m. */
const straight = (from: number, to: number, east = 0) =>
  Array.from({ length: Math.abs(to - from) / 10 + 1 }, (_, i) => at(i, from + Math.sign(to - from) * i * 10, east));
const share = (lines: Place[][], random = Math.random) =>
  hideEnds(lines, newHiddenPlaces(lines, [], random));
const nearest = (lines: Place[][], place: Place) =>
  Math.min(...lines.flat().map((point) => metersBetween(point, place)));

test('nothing within 200 m of the start or end is left, whatever the random shift', () => {
  const walk = straight(0, 3000);
  for (let i = 0; i < 200; i++) {
    const shown = share([walk]);
    expect(nearest(shown, walk[0])).toBeGreaterThanOrEqual(200);
    expect(nearest(shown, walk.at(-1)!)).toBeGreaterThanOrEqual(200);
    expect(shown.flat().length).toBeGreaterThan(150);
  }
});

test('hides the start again when the route passes by later', () => {
  const walk = [...straight(0, 1500), ...straight(1500, -1500, 40)];
  const shown = share([walk]);
  expect(nearest(shown, walk[0])).toBeGreaterThanOrEqual(200);
  expect(shown).toHaveLength(2);
});

test('does not draw a line across a hidden place when points are far apart', () => {
  const home = at(0, 0);
  const walk = [home, at(60, 600, 600), at(300, 0, 600), at(500, 0, -600), at(700, 1500, -600)];
  const shown = share([walk]);
  const crossing = shown.some((line) =>
    line.some((point, i) => i > 0 && Math.sign(point.longitude - home.longitude) !== Math.sign(line[i - 1].longitude - home.longitude)),
  );
  expect(crossing).toBe(false);
});

test('leaves nothing of a short walk', () => {
  expect(share([straight(0, 400)])).toEqual([]);
  expect(share([])).toEqual([]);
});

test('uses the same circle again for the same place', () => {
  const first = newHiddenPlaces([straight(0, 3000)], [], Math.random);
  expect(first).toHaveLength(2);
  const nextDay = [straight(10, 3010, 8)];
  expect(newHiddenPlaces(nextDay, first, Math.random)).toEqual([]);
  const elsewhere = [straight(0, 9000)];
  expect(newHiddenPlaces(elsewhere, first, Math.random)).toHaveLength(1);
});

test('a loop needs one circle only', () => {
  const loop = [...straight(0, 1000), ...straight(1000, 0, 300), at(999, 0)];
  expect(newHiddenPlaces([loop], [], Math.random)).toHaveLength(1);
});

test('the circle is not centred on the start', () => {
  const walk = straight(0, 3000);
  const [circle] = newHiddenPlaces([walk], [], always(0.5));
  const shift = metersBetween(circle.center, walk[0]);
  expect(shift).toBeGreaterThan(20);
  expect(shift).toBeLessThanOrEqual(HIDE_RULES.shiftMeters);
  expect(circle.place).toMatchObject({ latitude: walk[0].latitude });
});

test('keeps only places, no times', () => {
  const [line] = share([straight(0, 3000)]);
  expect(Object.keys(line[0]).sort()).toEqual(['latitude', 'longitude']);
});

test('a start close to a known place is still at least 200 m from what is shown', () => {
  for (let i = 0; i < 200; i++) {
    const known = newHiddenPlaces([straight(0, 3000)], [], Math.random);
    const walk = straight(-45, 2955);
    expect(newHiddenPlaces([walk], known, Math.random)).toEqual([]);
    const shown = hideEnds([walk], known);
    expect(nearest(shown, walk[0])).toBeGreaterThanOrEqual(200);
    expect(nearest(shown, walk.at(-1)!)).toBeGreaterThanOrEqual(200);
  }
});
