import { localDate, weekStart } from '@/domain/calendar';
import type { WalkSummary } from '@/storage/types';

/** What I walked since Monday, rounded to 100 m like a shared walk. */
export function weekDistance(walks: WalkSummary[], now = Date.now()) {
  const start = weekStart(now);
  const meters = walks
    .filter(({ startedAt }) => startedAt >= start)
    .reduce((total, { distanceMeters }) => total + distanceMeters, 0);
  return { week: localDate(start), distanceMeters: Math.round(meters / 100) * 100 };
}
