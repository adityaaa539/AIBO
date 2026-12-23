import { weekDistance } from '../week';

const walk = (startedAt: Date, distanceMeters: number) => ({ id: 1, startedAt: startedAt.getTime(), durationMs: 1, distanceMeters });

test('adds up the walks since Monday, rounded to 100 m', () => {
  const now = new Date(2026, 11, 23, 12).getTime();
  const walks = [
    walk(new Date(2026, 11, 23, 8), 1234),
    walk(new Date(2026, 11, 21, 0, 0), 2000),
    walk(new Date(2026, 11, 20, 23, 59), 9000),
  ];
  expect(weekDistance(walks, now)).toEqual({ week: '2026-12-21', distanceMeters: 3200 });
  expect(weekDistance([], now)).toEqual({ week: '2026-12-21', distanceMeters: 0 });
});
