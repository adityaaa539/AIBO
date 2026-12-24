import { CLIMB_RULES as rules } from './config';
import type { GeoPoint } from './types';

export interface ClimbMeter {
  add(point: GeoPoint): void;
  /** Nothing is measured from here to the next point. */
  pause(): void;
  /** Null when the phone gave too few usable heights. */
  getMeters(): number | null;
}

const average = (values: number[]) => values.reduce((sum, value) => sum + value, 0) / values.length;

/**
 * Adds up how far it went up. GPS heights wander by several metres, and adding every small rise
 * gives hundreds of metres on flat ground. So it takes the average of each minute, and counts a
 * rise only when it is clearly larger than the error the phone reports.
 */
export function createClimbMeter(): ClimbMeter {
  let climbed = 0;
  let points = 0;
  let usable = 0;
  let minutes = 0;
  let minute: { startedAt: number; heights: number[]; errors: number[] } | null = null;
  let bottom: number | null = null;
  /** Set while going up, after enough of a rise. */
  let top: number | null = null;

  const addMinute = (height: number, needed: number) => {
    minutes += 1;
    if (bottom === null || (top === null && height < bottom)) {
      bottom = height;
    } else if (top === null) {
      if (height - bottom >= needed) top = height;
    } else if (height > top) {
      top = height;
    } else if (top - height >= needed) {
      climbed += top - bottom;
      bottom = height;
      top = null;
    }
  };

  return {
    add({ time, altitude, altitudeAccuracy }) {
      points += 1;
      if (altitude === null || altitudeAccuracy === null || altitudeAccuracy > rules.maxErrorMeters) return;
      usable += 1;
      if (minute && time - minute.startedAt >= rules.averageOverMs) {
        const needed = Math.max(rules.minRiseMeters, rules.riseFactor * average(minute.errors));
        addMinute(average(minute.heights), needed);
        minute = null;
      }
      minute ??= { startedAt: time, heights: [], errors: [] };
      minute.heights.push(altitude);
      minute.errors.push(altitudeAccuracy);
    },

    pause() {
      if (top !== null && bottom !== null) climbed += top - bottom;
      minute = bottom = top = null;
    },

    getMeters() {
      if (minutes === 0 || usable < points * rules.minUsableShare) return null;
      return climbed + (top !== null && bottom !== null ? top - bottom : 0);
    },
  };
}
