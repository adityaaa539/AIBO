import { distanceTicks, heightScale, speedScale } from '../scale';

test('speed starts at 0 and ends at a round pace or speed', () => {
  // 10:43 per km. The lines are 20:00 and 10:00.
  expect(speedScale('walk', [1.2, 1.55])).toEqual([0, 3, 6]);
  expect(speedScale('run', [3])).toEqual([0, 6, 12]);
  expect(speedScale('ride', [6, 9])).toEqual([0, 20, 40]);
  expect(speedScale('run', [20])).toEqual([0, 20, 40]);
});

test('flat ground looks flat, because the errors of the phone would look like hills', () => {
  expect(heightScale([0, 6, -4])).toEqual([-25, 0, 25]);
  const [bottom, , top] = heightScale([0, 180, 20]);
  expect(bottom).toBeLessThanOrEqual(0);
  expect(top).toBeGreaterThanOrEqual(180);
  expect(heightScale([0, -90])[0]).toBeLessThanOrEqual(-90);
});

test('distance has a few round marks', () => {
  expect(distanceTicks(3150)).toEqual([0, 1000, 2000, 3000]);
  expect(distanceTicks(900)).toEqual([0, 200, 400, 600, 800]);
  expect(distanceTicks(42_500)).toEqual([0, 10_000, 20_000, 30_000, 40_000]);
});
