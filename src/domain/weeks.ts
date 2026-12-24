import { weekStart } from './calendar';

export interface WeekTotal {
  /** Midnight at the start of its Monday, on this phone. */
  start: number;
  distanceMeters: number;
  durationMs: number;
  count: number;
}

interface Activity {
  startedAt: number;
  distanceMeters: number;
  durationMs: number;
}

/** Totals for this week and the ones before it, the oldest first. Weeks without activities are zero. */
export function weeklyTotals(activities: Activity[], now: number, weeks: number): WeekTotal[] {
  const monday = new Date(weekStart(now));
  const totals = Array.from({ length: weeks }, (_, i) => {
    // Counted in calendar days, because a week with a clock change is not 168 hours long.
    const daysAgo = 7 * (weeks - 1 - i);
    const start = new Date(monday.getFullYear(), monday.getMonth(), monday.getDate() - daysAgo);
    return { start: start.getTime(), distanceMeters: 0, durationMs: 0, count: 0 };
  });
  for (const { startedAt, distanceMeters, durationMs } of activities) {
    const start = weekStart(startedAt);
    const total = totals.find((week) => week.start === start);
    if (!total) continue;
    total.distanceMeters += distanceMeters;
    total.durationMs += durationMs;
    total.count += 1;
  }
  return totals;
}
