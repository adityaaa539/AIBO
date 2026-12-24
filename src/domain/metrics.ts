import { MIN_DISTANCE_FOR_PACE_METERS } from './config';
import { isOnFoot, type Sport } from './sports';
import type { Segment } from './types';

/** Time spent recording, without pauses. */
export function activeDurationMs(segments: Segment[], now: number): number {
  return segments.reduce(
    (total, { startedAt, endedAt }) => total + Math.max(0, (endedAt ?? now) - startedAt),
    0,
  );
}

export function paceSecondsPerKm(distanceMeters: number, durationMs: number): number | null {
  if (distanceMeters < MIN_DISTANCE_FOR_PACE_METERS) return null;
  return durationMs / distanceMeters;
}

export const formatDistance = (meters: number) => `${(meters / 1000).toFixed(2)} km`;

export function formatDuration(ms: number): string {
  const total = Math.floor(ms / 1000);
  const hours = Math.floor(total / 3600);
  const minutes = Math.floor((total % 3600) / 60);
  const seconds = String(total % 60).padStart(2, '0');
  return hours > 0
    ? `${hours}:${String(minutes).padStart(2, '0')}:${seconds}`
    : `${minutes}:${seconds}`;
}

export function formatPace(secondsPerKm: number | null): string {
  if (secondsPerKm === null) return '–';
  const total = Math.round(secondsPerKm);
  return `${Math.floor(total / 60)}:${String(total % 60).padStart(2, '0')} /km`;
}

/** Rounded to 10 m, because it is not known better than that. */
export const formatClimb = (meters: number | null) =>
  meters === null ? '–' : `${Math.round(meters / 10) * 10} m`;

/** Pace on foot, speed on a bicycle. */
export const describePace = (sport: Sport, secondsPerKm: number | null) =>
  isOnFoot(sport)
    ? { label: 'Pace', value: formatPace(secondsPerKm) }
    : { label: 'Speed', value: secondsPerKm === null ? '–' : `${(3600 / secondsPerKm).toFixed(1)} km/h` };
