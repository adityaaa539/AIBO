import * as Location from 'expo-location';

export type LocationProblem = 'denied' | 'approximate' | 'switched-off';

/** Asks for precise location if needed. Returns null when it can be used. */
export async function requestLocation(): Promise<LocationProblem | null> {
  const permission = await Location.requestForegroundPermissionsAsync();
  if (!permission.granted) return 'denied';
  if (permission.android?.accuracy === 'coarse') return 'approximate';
  if (!(await Location.hasServicesEnabledAsync())) return 'switched-off';
  return null;
}
