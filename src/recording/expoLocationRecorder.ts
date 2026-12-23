import * as Location from 'expo-location';
import * as TaskManager from 'expo-task-manager';
import { PermissionsAndroid, Platform } from 'react-native';

import type { GeoPoint } from '@/domain/types';

import type { LocationRecorder } from './types';

const TASK = 'record-walk';

const OPTIONS: Location.LocationTaskOptions = {
  accuracy: Location.Accuracy.BestForNavigation,
  timeInterval: 3000,
  distanceInterval: 0,
  // With the screen off, hand over points once a minute. Android queues each hand-over as a
  // job, and Expo drops the oldest points when too many jobs are waiting.
  deferredUpdatesInterval: 60_000,
  foregroundService: {
    notificationTitle: 'Recording your walk',
    notificationBody: 'Tap to open AIBO.',
    killServiceOnDestroy: false,
  },
  activityType: Location.ActivityType.Fitness,
  pausesUpdatesAutomatically: false,
  showsBackgroundLocationIndicator: true,
};

const isPrecise = (permission: Location.LocationPermissionResponse) =>
  permission.android?.accuracy !== 'coarse';

export const expoLocationRecorder: LocationRecorder = {
  async isAllowed() {
    return (await Location.getForegroundPermissionsAsync()).granted;
  },

  async prepare() {
    const permission = await Location.requestForegroundPermissionsAsync();
    if (!permission.granted) return 'denied';
    if (!isPrecise(permission)) return 'approximate';
    if (!(await Location.hasServicesEnabledAsync())) return 'switched-off';
    if (Platform.OS === 'android' && Number(Platform.Version) >= 33) {
      // Recording also works when this is refused. Only the notification is hidden then.
      await PermissionsAndroid.request('android.permission.POST_NOTIFICATIONS');
    }
    return null;
  },

  start: () => Location.startLocationUpdatesAsync(TASK, OPTIONS),

  async stop() {
    if (await Location.hasStartedLocationUpdatesAsync(TASK)) {
      await Location.stopLocationUpdatesAsync(TASK);
    }
  },
};

/** Must run as soon as the app's code loads, because Android can start it without a screen. */
export function handleRecordedPoints(receive: (points: GeoPoint[]) => Promise<void>) {
  TaskManager.defineTask<{ locations: Location.LocationObject[] }>(TASK, async ({ data, error }) => {
    if (error) {
      console.warn('Location update failed', error.message);
      return;
    }
    await receive(
      data.locations.map(({ timestamp, coords }) => ({
        time: timestamp,
        latitude: coords.latitude,
        longitude: coords.longitude,
        accuracy: coords.accuracy,
      })),
    );
  });
}
