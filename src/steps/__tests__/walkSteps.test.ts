import type { StepAccess, StepReading, StepSource } from '../types';
import { loadWalkSteps } from '../walkSteps';

const MINUTE = 60_000;
const walk = { id: 1, startedAt: 0, endedAt: 20 * MINUTE, steps: null as StepReading | null };

function setup(options: { access?: StepAccess; count?: number; sources?: string[]; minutesAfter: number }) {
  const now = walk.endedAt + options.minutesAfter * MINUTE;
  const saved: StepReading[] = [];
  const windows: number[][] = [];
  const source: StepSource = {
    getAccess: async () => options.access ?? 'granted',
    requestAccess: async () => options.access ?? 'granted',
    read: async (from, to) => {
      windows.push([from, to]);
      return { count: options.count ?? 0, sources: options.sources ?? [], readAt: now };
    },
    openSettings: () => {},
  };
  const save = async (_: number, reading: StepReading) => void saved.push(reading);
  const load = (w = walk) => loadWalkSteps(w, { source, save, now: () => now });
  return { load, saved, windows, source };
}

test('reads steps for exactly the time of the walk and saves them', async () => {
  const { load, saved, windows } = setup({ count: 2300, sources: ['android'], minutesAfter: 10 });
  expect(await load()).toEqual({ kind: 'ready', count: 2300, sources: ['android'] });
  expect(windows).toEqual([[0, 20 * MINUTE]]);
  expect(saved).toHaveLength(1);
});

test('right after a walk the number is only a part so far', async () => {
  const { load, saved } = setup({ count: 1800, sources: ['android'], minutesAfter: 1 });
  expect(await load()).toEqual({ kind: 'waiting', count: 1800 });
  expect(saved).toEqual([]);
});

test('no steps yet is not shown as zero', async () => {
  const { load } = setup({ minutesAfter: 1 });
  expect(await load()).toEqual({ kind: 'waiting', count: null });
});

test('says there is no data when nothing arrived', async () => {
  const { load, saved } = setup({ minutesAfter: 60 });
  expect(await load()).toEqual({ kind: 'no-data' });
  expect(saved).toEqual([]);
});

test('a source that really counted zero is shown as zero', async () => {
  const { load } = setup({ count: 0, sources: ['android'], minutesAfter: 60 });
  expect(await load()).toEqual({ kind: 'ready', count: 0, sources: ['android'] });
});

test.each<Exclude<StepAccess, 'granted'>>(['not-granted', 'not-installed', 'update-needed'])(
  'says why there are no steps: %s',
  async (access) => {
    const { load, windows } = setup({ access, minutesAfter: 60 });
    expect(await load()).toEqual({ kind: 'no-access', access });
    expect(windows).toEqual([]);
  },
);

test('keeps saved steps when access is taken away later', async () => {
  const { load } = setup({ access: 'not-granted', minutesAfter: 60 });
  const steps = { count: 2300, sources: ['android'], readAt: 30 * MINUTE };
  expect(await load({ ...walk, steps })).toEqual({ kind: 'ready', count: 2300, sources: ['android'] });
});

test('picks up steps that a watch delivers later on the same day', async () => {
  const { load, saved } = setup({ count: 2500, sources: ['android', 'watch'], minutesAfter: 120 });
  const steps = { count: 2300, sources: ['android'], readAt: walk.endedAt + 6 * MINUTE };
  expect(await load({ ...walk, steps })).toMatchObject({ kind: 'ready', count: 2500 });
  expect(saved).toHaveLength(1);
});

test('stops asking after a day', async () => {
  const { load, windows } = setup({ count: 1, sources: ['x'], minutesAfter: 60 * 48 });
  const steps = { count: 2300, sources: ['android'], readAt: walk.endedAt + 6 * MINUTE };
  expect(await load({ ...walk, steps })).toMatchObject({ kind: 'ready', count: 2300 });
  expect(windows).toEqual([]);
});

test('a reading error is reported and is not a number', async () => {
  jest.spyOn(console, 'warn').mockImplementation(() => {});
  const { load, source } = setup({ minutesAfter: 60 });
  source.read = async () => {
    throw new Error('Health Connect is busy');
  };
  expect(await load()).toEqual({ kind: 'failed' });
});
