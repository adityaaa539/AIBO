import { weeklyTotals } from '../weeks';

const walk = (startedAt: Date, distanceMeters: number, durationMs = 60_000) => ({
  startedAt: startedAt.getTime(),
  distanceMeters,
  durationMs,
});
const wednesday = new Date(2026, 11, 23, 12).getTime();

test('adds up each week, the oldest first, and keeps empty weeks', () => {
  const walks = [
    walk(new Date(2026, 11, 23, 8), 1200),
    walk(new Date(2026, 11, 21, 0, 0), 2000),
    walk(new Date(2026, 11, 20, 23, 59), 900),
    walk(new Date(2026, 11, 6, 9), 5000),
  ];
  expect(weeklyTotals(walks, wednesday, 3)).toEqual([
    { start: new Date(2026, 11, 7).getTime(), distanceMeters: 0, durationMs: 0, count: 0 },
    { start: new Date(2026, 11, 14).getTime(), distanceMeters: 900, durationMs: 60_000, count: 1 },
    { start: new Date(2026, 11, 21).getTime(), distanceMeters: 3200, durationMs: 120_000, count: 2 },
  ]);
});

test('every week starts on a Monday at midnight, also when the clocks change', () => {
  const weeks = weeklyTotals([], new Date(2026, 3, 8).getTime(), 30);
  expect(weeks).toHaveLength(30);
  for (const { start } of weeks) {
    const date = new Date(start);
    expect([date.getDay(), date.getHours()]).toEqual([1, 0]);
  }
});
