import { tracePath } from '../trace';
import { at } from './helpers';

const numbers = (path: string) => path.match(/-?\d+(\.\d+)?/g)!.map(Number);

test('fits a route into a square, north up, without stretching it', () => {
  // 200 m north, then 100 m east.
  const path = tracePath([[at(0, 0), at(1, 200), at(2, 200, 100)]], 100, 10);
  const [x1, y1, x2, y2, x3, y3] = numbers(path);
  expect([y1, y2, y3]).toEqual([90, 10, 10]);
  expect(x2).toBe(x1);
  expect(x3 - x2).toBeCloseTo(40, 0);
  expect((x1 + x3) / 2).toBeCloseTo(50, 0);
});

test('starts again after a pause and keeps long routes short', () => {
  const long = Array.from({ length: 5000 }, (_, i) => at(i, i));
  const path = tracePath([long, [at(0, 0, 50), at(1, 10, 50)]], 100, 10);
  expect(path.match(/M/g)).toHaveLength(2);
  expect(path.match(/L/g)!.length).toBeLessThan(160);
  expect(numbers(path).slice(-4, -2)).not.toEqual(numbers(path).slice(-2));
});

test('nothing to draw', () => {
  expect(tracePath([], 100, 10)).toBe('');
  expect(tracePath([[at(0, 0)]], 100, 10)).toBe('');
});
