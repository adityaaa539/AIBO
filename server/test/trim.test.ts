import { expect, test } from 'vitest';

import { lengthOf, withoutDeadEnds } from '../src/trim.js';
import { line, square } from './helpers.js';

test('cuts a stretch that is walked in and straight back out', () => {
  const loop = line([0, 0], [100, 0], [100, 50], [150, 50], [200, 50], [150, 50], [100, 50], [100, 100], [0, 100], [0, 0]);
  expect(withoutDeadEnds(loop)).toEqual(line([0, 0], [100, 0], [100, 50], [100, 100], [0, 100], [0, 0]));
});

test('keeps the way to a loop and back', () => {
  const loop = line([0, 0], [100, 0], [200, 0], [200, 100], [100, 0], [0, 0]);
  expect(withoutDeadEnds(loop)).toEqual(loop);
});

test('leaves nothing of a route that is only there and back', () => {
  expect(withoutDeadEnds(line([0, 0], [100, 0], [200, 0], [100, 0], [0, 0]))).toHaveLength(1);
});

test('ignores a point given twice', () => {
  expect(withoutDeadEnds(line([0, 0], [100, 0], [100, 0], [50, 50]))).toHaveLength(3);
});

test('measures length in metres', () => {
  expect(lengthOf(square(0, 0, 500))).toBeCloseTo(2000, -2);
});
