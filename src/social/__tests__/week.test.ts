import type { Sport } from '@/domain/sports';

import { weekDistance } from '../week';

const walk = (startedAt: Date, distanceMeters: number, sport: Sport = 'walk') => ({ id: 1, name: null, sport, startedAt: startedAt.getTime(), durationMs: 1, distanceMeters });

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

test('counts everything on foot, but no rides', () => {
  const now = new Date(2026, 11, 23, 12).getTime();
  const morning = new Date(2026, 11, 23, 8);
  const activities = [walk(morning, 1000), walk(morning, 2000, 'run'), walk(morning, 4000, 'hike'), walk(morning, 30_000, 'ride')];
  expect(weekDistance(activities, now).distanceMeters).toBe(7000);
});
