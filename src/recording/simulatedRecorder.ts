import type { Sport } from '@/domain/sports';
import type { GeoPoint, Place } from '@/domain/types';

import type { LocationRecorder } from './types';

const EVERY_MS = 3000;
const SPEED_KMH: Record<Sport, number> = { walk: 5, run: 11, ride: 22, hike: 4 };
/** A square in Berlin's Tiergarten, a public park. */
const CORNER: Place = { latitude: 52.5125, longitude: 13.355 };
const SIDE_METERS = 500;
const HILL_METERS = 30;
const ACCURACY_METERS = 5;
const METERS_PER_DEGREE = 111_195;

/** GPS error drifts slowly instead of jumping about. */
function drift(meters: number) {
  let error = 0;
  return () => (error = 0.95 * error + (Math.random() - 0.5) * meters);
}

/** For development only: acts as if someone moved around a square with one hill, in real time. */
export function createSimulatedRecorder(receive: (points: GeoPoint[]) => Promise<void>): LocationRecorder {
  const [north, east, up] = [drift(3), drift(3), drift(3)];
  let meters = 0;
  let timer: ReturnType<typeof setInterval> | null = null;

  const pointAt = (along: number, speed: number): GeoPoint => {
    const round = along % (4 * SIDE_METERS);
    const side = Math.floor(round / SIDE_METERS);
    const rest = round % SIDE_METERS;
    const [y, x] = [
      [rest, 0],
      [SIDE_METERS, rest],
      [SIDE_METERS - rest, SIDE_METERS],
      [0, SIDE_METERS - rest],
    ][side];
    const shrink = Math.cos((CORNER.latitude * Math.PI) / 180);
    return {
      time: Date.now(),
      latitude: CORNER.latitude + (y + north()) / METERS_PER_DEGREE,
      longitude: CORNER.longitude + (x + east()) / (METERS_PER_DEGREE * shrink),
      accuracy: ACCURACY_METERS,
      altitude: 75 + HILL_METERS * Math.sin((Math.PI * round) / (4 * SIDE_METERS)) + up(),
      altitudeAccuracy: 3,
      speed,
    };
  };
  const stop = async () => {
    if (timer) clearInterval(timer);
    timer = null;
  };

  return {
    isAllowed: async () => true,
    isSwitchedOn: async () => true,
    prepare: async () => null,
    async start(sport) {
      await stop();
      const speed = SPEED_KMH[sport] / 3.6;
      timer = setInterval(() => {
        meters += (speed * EVERY_MS) / 1000;
        void receive([pointAt(meters, speed)]);
      }, EVERY_MS);
    },
    stop,
  };
}
