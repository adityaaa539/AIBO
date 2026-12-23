import { MIN_DISTANCE_FOR_PACE_METERS } from './config';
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
