import type { Sport } from './sports';

/** The date on this phone, as 2026-12-23. */
export function localDate(time: number): string {
  const date = new Date(time);
  const two = (part: number) => String(part).padStart(2, '0');
  return `${date.getFullYear()}-${two(date.getMonth() + 1)}-${two(date.getDate())}`;
}

/** Midnight at the start of this week's Monday, on this phone. */
export function weekStart(now: number): number {
  const date = new Date(now);
  const daysSinceMonday = (date.getDay() + 6) % 7;
  return new Date(date.getFullYear(), date.getMonth(), date.getDate() - daysSinceMonday).getTime();
}

/** What to call an activity that has no name of its own. */
export function nameByTime(time: number, sport: Sport): string {
  const hour = new Date(time).getHours();
  if (hour >= 5 && hour < 12) return `Morning ${sport}`;
  if (hour >= 12 && hour < 17) return `Afternoon ${sport}`;
  if (hour >= 17 && hour < 22) return `Evening ${sport}`;
  return `Night ${sport}`;
}
