import { localDate, weekStart } from '@/domain/calendar';
import { isOnFoot } from '@/domain/sports';
import type { WalkSummary } from '@/storage/types';

/** What I covered on foot since Monday, rounded to 100 m like a shared walk. A ride would beat every walk. */
export function weekDistance(walks: WalkSummary[], now = Date.now()) {
  const start = weekStart(now);
  const meters = walks
    .filter(({ sport, startedAt }) => isOnFoot(sport) && startedAt >= start)
    .reduce((total, { distanceMeters }) => total + distanceMeters, 0);
  return { week: localDate(start), distanceMeters: Math.round(meters / 100) * 100 };
}
