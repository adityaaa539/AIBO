import { computeTrack } from '@/domain/track';
import type { GeoPoint } from '@/domain/types';

import { createSimulatedRecorder } from '../simulatedRecorder';

const MINUTE = 60_000;

beforeEach(() => jest.useFakeTimers({ now: 1_000_000 }));
afterEach(() => jest.useRealTimers());

const setup = () => {
  const points: GeoPoint[] = [];
  return { points, recorder: createSimulatedRecorder(async (added) => void points.push(...added)) };
};

test.each([
  ['walk', 5],
  ['ride', 22],
] as const)('a simulated %s moves at about %d km/h', async (sport, kmh) => {
  const { points, recorder } = setup();
  expect(await recorder.prepare()).toBeNull();
  await recorder.start(sport);
  jest.advanceTimersByTime(30 * MINUTE);
  await recorder.stop();
  const track = computeTrack({ sport, segments: [{ startedAt: 0, endedAt: null, points }] });
  expect(track.distanceMeters / (kmh * 500)).toBeGreaterThan(0.93);
  expect(track.distanceMeters / (kmh * 500)).toBeLessThan(1.07);
  expect(track.climbMeters).not.toBeNull();
});

test('stops, and goes on from the same place', async () => {
  const { points, recorder } = setup();
  await recorder.start('walk');
  jest.advanceTimersByTime(MINUTE);
  await recorder.stop();
  const count = points.length;
  expect(count).toBe(20);
  jest.advanceTimersByTime(MINUTE);
  expect(points).toHaveLength(count);
  await recorder.start('walk');
  await recorder.start('walk');
  jest.advanceTimersByTime(3000);
  expect(points).toHaveLength(count + 1);
  expect(Math.abs(points[count].latitude - points[count - 1].latitude)).toBeLessThan(0.0005);
});
