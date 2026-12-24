import type { Sport } from '@/domain/sports';

export const formatWhen = (time: number) =>
  new Date(time).toLocaleString(undefined, {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });

/** A date such as 2026-12-23, without a time of day. */
export function formatDay(date: string): string {
  const [year, month, day] = date.split('-').map(Number);
  return new Date(year, month - 1, day).toLocaleDateString(undefined, {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });
}

/** 5 Oct */
export const formatShortDay = (time: number) =>
  new Date(time).toLocaleDateString(undefined, { day: 'numeric', month: 'short' });

/** What to call an activity that has no name of its own. */
export function nameByTime(time: number, sport: Sport): string {
  const hour = new Date(time).getHours();
  if (hour >= 5 && hour < 12) return `Morning ${sport}`;
  if (hour >= 12 && hour < 17) return `Afternoon ${sport}`;
  if (hour >= 17 && hour < 22) return `Evening ${sport}`;
  return `Night ${sport}`;
}
