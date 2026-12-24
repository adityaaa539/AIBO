import { isOnFoot, type Sport } from './sports';

/** Tops in km/h. On foot, each and its half are a whole number of minutes per kilometre. */
const TOPS_ON_FOOT = [4, 5, 6, 7.5, 10, 12, 15, 20, 30, 40];
const TOPS_ON_WHEELS = [10, 20, 30, 40, 60, 80, 100];
/** Errors in height wander by several metres. A smaller scale would make hills of them. */
const MIN_HEIGHT_RANGE = 50;
const HEIGHT_STEPS = [25, 50, 100, 200, 250, 500, 1000, 2000, 5000];
const DISTANCE_STEPS = [100, 200, 500, 1000, 2000, 5000, 10_000, 20_000, 50_000, 100_000];
const MAX_TICKS = 5;

/** Three lines in km/h, from 0. */
export function speedScale(sport: Sport, metersPerSecond: number[]): number[] {
  const tops = isOnFoot(sport) ? TOPS_ON_FOOT : TOPS_ON_WHEELS;
  const highest = Math.max(...metersPerSecond) * 3.6;
  const top = tops.find((option) => option >= highest) ?? tops[tops.length - 1];
  return [0, top / 2, top];
}

/** Three lines in metres above the start. */
export function heightScale(heights: number[]): number[] {
  const [low, high] = [Math.min(...heights), Math.max(...heights)];
  for (const step of HEIGHT_STEPS) {
    const bottom = Math.floor(low / step) * step;
    if (2 * step >= MIN_HEIGHT_RANGE && bottom + 2 * step >= high) return [bottom, bottom + step, bottom + 2 * step];
  }
  return [low, (low + high) / 2, high];
}

/** Round distances in metres, from 0. */
export function distanceTicks(meters: number): number[] {
  const step = DISTANCE_STEPS.find((option) => meters / option < MAX_TICKS) ?? meters;
  return Array.from({ length: Math.floor(meters / step) + 1 }, (_, i) => i * step);
}
