import * as Location from 'expo-location';

import { requestLocation } from '../access';
import { expoPlaceFinder } from '../currentPlace';

jest.mock('expo-location', () => ({
  Accuracy: { High: 4 },
  getLastKnownPositionAsync: jest.fn(),
  getCurrentPositionAsync: jest.fn(),
}));
jest.mock('../access', () => ({ requestLocation: jest.fn() }));

const position = { coords: { latitude: 1, longitude: 2, accuracy: 5 } } as Location.LocationObject;

beforeEach(() => {
  jest.mocked(requestLocation).mockResolvedValue(null);
  jest.mocked(Location.getLastKnownPositionAsync).mockResolvedValue(null);
  jest.mocked(Location.getCurrentPositionAsync).mockReset().mockResolvedValue(position);
});

test('does not look for the place without permission', async () => {
  jest.mocked(requestLocation).mockResolvedValue('denied');
  expect(await expoPlaceFinder.find()).toEqual({ problem: 'denied' });
  expect(Location.getCurrentPositionAsync).not.toHaveBeenCalled();
});

test('finds the place, and uses a recent one when there is one', async () => {
  expect(await expoPlaceFinder.find()).toEqual({ place: { latitude: 1, longitude: 2 } });
  jest.mocked(Location.getLastKnownPositionAsync).mockResolvedValue(position);
  jest.mocked(Location.getCurrentPositionAsync).mockClear();
  expect(await expoPlaceFinder.find()).toEqual({ place: { latitude: 1, longitude: 2 } });
  expect(Location.getCurrentPositionAsync).not.toHaveBeenCalled();
});

test('gives up after a while instead of waiting forever', async () => {
  jest.useFakeTimers();
  jest.mocked(Location.getCurrentPositionAsync).mockReturnValue(new Promise(() => {}));
  const result = expoPlaceFinder.find();
  await jest.advanceTimersByTimeAsync(20_000);
  expect(await result).toEqual({ problem: 'not-found' });
  jest.useRealTimers();
});
