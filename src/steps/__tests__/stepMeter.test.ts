import type { Sport } from '@/domain/sports';
import type { SessionPhase, SessionState } from '@/recording/walkSession';
import type { Walk } from '@/storage/types';

import type { LiveStepsAccess } from '../liveSteps';
import { createStepMeter } from '../stepMeter';

const setup = (access: LiveStepsAccess = 'granted') => {
  let state: SessionState = { phase: 'loading', walk: null, track: null, heardAt: null };
  const sessionListeners = new Set<() => void>();
  const watchers = new Set<(reading: number) => void>();
  const sensor = {
    requestAccess: jest.fn(async () => access),
    watch: jest.fn((listener: (reading: number) => void) => {
      watchers.add(listener);
      return () => void watchers.delete(listener);
    }),
  };
  const meter = createStepMeter({
    session: {
      getState: () => state,
      subscribe: (listener) => {
        sessionListeners.add(listener);
        return () => void sessionListeners.delete(listener);
      },
    },
    sensor,
  });
  const go = async (phase: SessionPhase, id?: number, sport: Sport = 'walk') => {
    state = { phase, walk: id === undefined ? null : ({ id, sport } as Walk), track: null, heardAt: null };
    sessionListeners.forEach((listener) => listener());
    await new Promise(process.nextTick);
  };
  const report = (reading: number) => watchers.forEach((listener) => listener(reading));
  return { meter, sensor, watchers, go, report };
};

test('counts from the start of the walk, whatever the sensor said before', async () => {
  const { meter, go, report } = setup();
  await go('idle');
  await go('recording', 1);
  expect(meter.getState()).toEqual({ kind: 'counting', count: 0 });
  report(5001);
  expect(meter.getState()).toEqual({ kind: 'counting', count: 0 });
  report(5013);
  expect(meter.getState()).toEqual({ kind: 'counting', count: 12 });
});

test('does not count on a bicycle', async () => {
  const { meter, sensor, go } = setup();
  await go('idle');
  await go('recording', 1, 'ride');
  expect(meter.getState()).toEqual({ kind: 'off' });
  expect(sensor.requestAccess).not.toHaveBeenCalled();
});

test('keeps counting through a pause, like the final number does', async () => {
  const { meter, sensor, go, report } = setup();
  await go('idle');
  await go('recording', 1);
  report(1);
  await go('paused', 1);
  report(21);
  await go('recording', 1);
  report(31);
  expect(meter.getState()).toEqual({ kind: 'counting', count: 30 });
  expect(sensor.watch).toHaveBeenCalledTimes(1);
});

test('stops after the walk and starts the next one at zero', async () => {
  const { meter, watchers, go, report } = setup();
  await go('idle');
  await go('recording', 1);
  report(1);
  report(50);
  await go('idle');
  expect(meter.getState()).toEqual({ kind: 'off' });
  expect(watchers.size).toBe(0);
  await go('recording', 2);
  report(60);
  report(63);
  expect(meter.getState()).toEqual({ kind: 'counting', count: 3 });
});

test('does not show a number for a walk that began before the app was closed', async () => {
  const { meter, sensor, go } = setup();
  await go('recording', 1);
  expect(meter.getState()).toEqual({ kind: 'lost' });
  await go('interrupted', 1);
  await go('recording', 1);
  expect(meter.getState()).toEqual({ kind: 'lost' });
  expect(sensor.watch).not.toHaveBeenCalled();
});

test.each(['refused', 'unavailable'] as const)('says when live steps are %s', async (access) => {
  const { meter, sensor, go } = setup(access);
  await go('idle');
  await go('recording', 1);
  expect(meter.getState()).toEqual({ kind: access });
  expect(sensor.watch).not.toHaveBeenCalled();
});

test('a sensor failure does not disturb the walk', async () => {
  jest.spyOn(console, 'warn').mockImplementation(() => {});
  const { meter, sensor, go } = setup();
  sensor.requestAccess.mockRejectedValue(new Error('broken'));
  await go('idle');
  await go('recording', 1);
  expect(meter.getState()).toEqual({ kind: 'unavailable' });
});

test('does not start counting when the walk ended during the permission question', async () => {
  const { meter, sensor, go } = setup();
  let answer = (_: LiveStepsAccess) => {};
  sensor.requestAccess.mockReturnValue(new Promise((resolve) => (answer = resolve)));
  await go('idle');
  await go('recording', 1);
  await go('idle');
  answer('granted');
  await new Promise(process.nextTick);
  expect(sensor.watch).not.toHaveBeenCalled();
  expect(meter.getState()).toEqual({ kind: 'off' });
});
