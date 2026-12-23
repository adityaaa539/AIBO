import { at } from '@/domain/__tests__/helpers';

import { boundsOf, toRouteShape } from '../routeShape';

const a = { ...at(0, 0), latitude: 52, longitude: 13 };
const b = { ...at(1, 0), latitude: 51, longitude: 14 };

test('puts longitude first, as maps expect, and keeps the lines apart', () => {
  expect(toRouteShape([[a, b], [b]]).geometry.coordinates).toEqual([
    [
      [13, 52],
      [14, 51],
    ],
    [[14, 51]],
  ]);
});

test('bounds are west, south, east, north', () => {
  expect(boundsOf([[a], [b]])).toEqual([13, 51, 14, 52]);
  expect(boundsOf([])).toBeNull();
});
