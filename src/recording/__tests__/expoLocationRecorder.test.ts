import * as Location from 'expo-location';
import * as TaskManager from 'expo-task-manager';
import { PermissionsAndroid } from 'react-native';

import type { GeoPoint } from '@/domain/types';

import { expoLocationRecorder, handleRecordedPoints } from '../expoLocationRecorder';

jest.mock('expo-location', () => ({
  Accuracy: { BestForNavigation: 6 },
  ActivityType: { Fitness: 3 },
  requestForegroundPermissionsAsync: jest.fn(),
  hasServicesEnabledAsync: jest.fn(),
  hasStartedLocationUpdatesAsync: jest.fn(),
  startLocationUpdatesAsync: jest.fn(),
  stopLocationUpdatesAsync: jest.fn(),
}));
jest.mock('expo-task-manager', () => ({ defineTask: jest.fn() }));

const permission = (granted: boolean, accuracy: 'fine' | 'coarse' | 'none') =>
  jest
    .mocked(Location.requestForegroundPermissionsAsync)
    .mockResolvedValue({ granted, android: { accuracy } } as Location.LocationPermissionResponse);

beforeEach(() => {
  jest.mocked(Location.hasServicesEnabledAsync).mockResolvedValue(true);
  jest.spyOn(PermissionsAndroid, 'request').mockResolvedValue('denied');
});

test('says what is wrong with location', async () => {
  permission(false, 'none');
  expect(await expoLocationRecorder.prepare()).toBe('denied');
  permission(true, 'coarse');
  expect(await expoLocationRecorder.prepare()).toBe('approximate');
  permission(true, 'fine');
  jest.mocked(Location.hasServicesEnabledAsync).mockResolvedValue(false);
  expect(await expoLocationRecorder.prepare()).toBe('switched-off');
});

test('recording is possible without the notification permission', async () => {
  permission(true, 'fine');
  expect(await expoLocationRecorder.prepare()).toBeNull();
});

test('the notification names the sport', async () => {
  await expoLocationRecorder.start('ride');
  const options = jest.mocked(Location.startLocationUpdatesAsync).mock.lastCall?.[1];
  expect(options?.foregroundService?.notificationTitle).toBe('Recording your ride');
});

test('stopping twice is harmless', async () => {
  jest.mocked(Location.hasStartedLocationUpdatesAsync).mockResolvedValue(false);
  await expoLocationRecorder.stop();
  expect(Location.stopLocationUpdatesAsync).not.toHaveBeenCalled();
});

test('a missing accuracy or altitude arrives as 0 and is saved as unknown', async () => {
  const received: GeoPoint[] = [];
  handleRecordedPoints(async (points) => void received.push(...points));
  const task = jest.mocked(TaskManager.defineTask).mock.lastCall![1];
  const coords = { latitude: 52, longitude: 13, accuracy: 0, altitude: 0, altitudeAccuracy: 0, speed: 0 };
  await task({ data: { locations: [{ timestamp: 5, coords }] }, error: null } as never);
  expect(received).toEqual([{ ...coords, time: 5, accuracy: null, altitude: null, altitudeAccuracy: null }]);
});

test('knows whether location is switched on', async () => {
  expect(await expoLocationRecorder.isSwitchedOn()).toBe(true);
});

test('hands over raw points with their accuracy, altitude and speed', async () => {
  const received: GeoPoint[] = [];
  handleRecordedPoints(async (points) => void received.push(...points));
  const task = jest.mocked(TaskManager.defineTask).mock.lastCall![1];
  const coords = { latitude: 52, longitude: 13, accuracy: 7, altitude: 30, altitudeAccuracy: 4, speed: 1 };
  await task({ data: { locations: [{ timestamp: 5.4, coords }] }, error: null } as never);
  expect(received).toEqual([{ time: 5, ...coords }]);
});
