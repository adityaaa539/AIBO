import * as Location from 'expo-location';
import * as TaskManager from 'expo-task-manager';
import { PermissionsAndroid, Platform } from 'react-native';

import type { Sport } from '@/domain/sports';
import type { GeoPoint } from '@/domain/types';
import { requestLocation } from '@/location/access';

import type { LocationRecorder } from './types';

const TASK = 'record-walk';

const optionsFor = (sport: Sport): Location.LocationTaskOptions => ({
  accuracy: Location.Accuracy.BestForNavigation,
  timeInterval: 3000,
  distanceInterval: 0,
  // With the screen off, hand over points once a minute. Android queues each hand-over as a
  // job, and Expo drops the oldest points when too many jobs are waiting.
  deferredUpdatesInterval: 60_000,
  foregroundService: {
    notificationTitle: `Recording your ${sport}`,
    notificationBody: 'Tap to open AIBO.',
    killServiceOnDestroy: false,
  },
  activityType: Location.ActivityType.Fitness,
  pausesUpdatesAutomatically: false,
  showsBackgroundLocationIndicator: true,
});

export const expoLocationRecorder: LocationRecorder = {
  async isAllowed() {
    return (await Location.getForegroundPermissionsAsync()).granted;
  },

  isSwitchedOn: () => Location.hasServicesEnabledAsync(),

  async prepare() {
    const problem = await requestLocation();
    if (problem) return problem;
    if (Platform.OS === 'android' && Number(Platform.Version) >= 33) {
      // Recording also works when this is refused. Only the notification is hidden then.
      await PermissionsAndroid.request('android.permission.POST_NOTIFICATIONS');
    }
    return null;
  },

  start: (sport) => Location.startLocationUpdatesAsync(TASK, optionsFor(sport)),

  async stop() {
    if (await Location.hasStartedLocationUpdatesAsync(TASK)) {
      await Location.stopLocationUpdatesAsync(TASK);
    }
  },
};

/** Expo hands over 0 when Android has no value. An exact 0 does not happen otherwise. */
const known = (value: number | null) => value || null;

/** Must run as soon as the app's code loads, because Android can start it without a screen. */
export function handleRecordedPoints(receive: (points: GeoPoint[]) => Promise<void>) {
  TaskManager.defineTask<{ locations: Location.LocationObject[] }>(TASK, async ({ data, error }) => {
    if (error) {
      console.warn('Location update failed', error.message);
      return;
    }
    await receive(
      data.locations.map(({ timestamp, coords }) => ({
        // Some phones report fractions of a millisecond.
        time: Math.round(timestamp),
        latitude: coords.latitude,
        longitude: coords.longitude,
        accuracy: known(coords.accuracy),
        altitude: known(coords.altitude),
        altitudeAccuracy: known(coords.altitudeAccuracy),
        speed: coords.speed,
      })),
    );
  });
}
