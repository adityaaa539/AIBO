import { expect, test } from 'vitest';

import { isSameLoop, measure } from '../src/measure.js';
import { emptyMap, line, square } from './helpers.js';

const walk = line([0, 0], [1000, 0]);

test('measures how much of a loop is lit, unlit and unknown', () => {
  const result = measure(walk, {
    ...emptyMap,
    streets: [
      { line: line([0, 0], [500, 0]), main: false, lighting: 'lit' },
      { line: line([500, 0], [700, 0]), main: false, lighting: 'unlit' },
      { line: line([700, 0], [1000, 0]), main: false, lighting: 'unknown' },
    ],
  });
  expect(result.lit).toBeCloseTo(0.5, 1);
  expect(result.unlit).toBeCloseTo(0.2, 1);
  expect(result.lightingUnknown).toBeCloseTo(0.3, 1);
});

test('lighting is unknown where the map has no street', () => {
  expect(measure(walk, emptyMap)).toMatchObject({ lit: 0, unlit: 0, lightingUnknown: 1 });
});

test('uses the street being walked, not a lit one next to it', () => {
  const result = measure(walk, {
    ...emptyMap,
    streets: [
      { line: line([0, 0], [1000, 0]), main: false, lighting: 'unknown' },
      { line: line([0, 10], [1000, 10]), main: false, lighting: 'lit' },
    ],
  });
  expect(result.lit).toBe(0);
});

test('a pavement beside a main road is along a main road', () => {
  const result = measure(walk, {
    ...emptyMap,
    streets: [
      { line: line([0, 0], [1000, 0]), main: false, lighting: 'unknown' },
      { line: line([0, 12], [400, 12]), main: true, lighting: 'unknown' },
      { line: line([0, 80], [1000, 80]), main: true, lighting: 'unknown' },
    ],
  });
  expect(result.mainRoad).toBeCloseTo(0.4, 1);
});

test('green counts inside a park and just beside it, but not in a hole or far away', () => {
  const inside = measure(walk, { ...emptyMap, green: [[square(200, -300, 600)]] });
  expect(inside.green).toBeCloseTo(0.65, 1);
  const beside = measure(walk, { ...emptyMap, green: [[square(0, 15, 1000)]] });
  expect(beside.green).toBeCloseTo(1, 1);
  const hole = measure(walk, { ...emptyMap, green: [[square(-500, -1000, 2000), square(-100, -600, 1200)]] });
  expect(hole.green).toBe(0);
  const far = measure(walk, { ...emptyMap, green: [[square(0, 60, 1000)]] });
  expect(far.green).toBe(0);
});

test('knows which green stretches are not mapped as lit', () => {
  const result = measure(walk, {
    streets: [{ line: line([0, 0], [500, 0]), main: false, lighting: 'lit' }],
    green: [[square(-100, -600, 1200)]],
  });
  expect(result.greenNotLit).toBeCloseTo(0.5, 1);
});

test('recognises the same loop walked the other way round', () => {
  const loop = square(0, 0, 500);
  expect(isSameLoop(loop, [...loop].reverse())).toBe(true);
  expect(isSameLoop(loop, square(-500, 0, 500))).toBe(false);
});
