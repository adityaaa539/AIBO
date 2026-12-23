import { loadTodaySteps } from '../todaySteps';
import type { StepAccess } from '../types';

const now = new Date(2026, 11, 23, 15, 30).getTime();
const source = (access: StepAccess, count = 0, sources: string[] = []) => ({
  getAccess: async () => access,
  requestAccess: async () => access,
  read: jest.fn(async () => ({ count, sources, readAt: now })),
  openSettings: () => {},
});

test('counts from midnight on the phone', async () => {
  const phone = source('granted', 4210, ['android']);
  expect(await loadTodaySteps(phone, now)).toEqual({ kind: 'ready', count: 4210, sources: ['android'] });
  expect(phone.read).toHaveBeenCalledWith(new Date(2026, 11, 23).getTime(), now);
});

test('no data is not zero', async () => {
  expect(await loadTodaySteps(source('granted'), now)).toEqual({ kind: 'no-data' });
});

test('says when steps are not connected or cannot be read', async () => {
  jest.spyOn(console, 'warn').mockImplementation(() => {});
  expect(await loadTodaySteps(source('not-granted'), now)).toEqual({ kind: 'no-access', access: 'not-granted' });
  const broken = source('granted');
  broken.read.mockRejectedValue(new Error('broken'));
  expect(await loadTodaySteps(broken, now)).toEqual({ kind: 'failed' });
});
