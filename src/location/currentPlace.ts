import * as Location from 'expo-location';

import type { Place } from '@/domain/types';

import { requestLocation, type LocationProblem } from './access';

export type CurrentPlace = { place: Place } | { problem: LocationProblem | 'not-found' };

/** Finds where the user is, once. */
export interface PlaceFinder {
  find(): Promise<CurrentPlace>;
}

const TIMEOUT_MS = 20_000;

export const expoPlaceFinder: PlaceFinder = {
  async find() {
    const problem = await requestLocation();
    if (problem) return { problem };
    const recent = await Location.getLastKnownPositionAsync({ maxAge: 60_000, requiredAccuracy: 100 });
    const position = recent ?? (await currentPosition());
    if (!position) return { problem: 'not-found' };
    const { latitude, longitude } = position.coords;
    return { place: { latitude, longitude } };
  },
};

/** Without a time limit this could wait forever indoors. */
async function currentPosition(): Promise<Location.LocationObject | null> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const timeout = new Promise<null>((resolve) => {
    timer = setTimeout(() => resolve(null), TIMEOUT_MS);
  });
  const position = Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.High }).catch(() => null);
  try {
    return await Promise.race([position, timeout]);
  } finally {
    clearTimeout(timer);
  }
}
