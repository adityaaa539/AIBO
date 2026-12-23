import { afterEach, expect, test, vi } from 'vitest';

import { createHandler } from '../src/handler.js';
import { ServiceError, type LngLat } from '../src/types.js';
import { at, emptyMap, square } from './helpers.js';

const directions: [number, number][] = [
  [0, 0],
  [-750, 0],
  [0, -750],
  [-750, -750],
  [0, 0],
  [0, 0],
];
const loopFor = (seed: number, meters = 3000) => ({
  line: square(...directions[seed - 1], 750) as LngLat[],
  distanceMeters: meters,
});
const setup = (overrides = {}) => {
  const services = {
    fetchLoop: vi.fn(async ({ seed }: { seed: number }) => loopFor(seed)),
    fetchAreaMap: vi.fn(async () => emptyMap),
    ...overrides,
  };
  return { services, handle: createHandler(services) };
};
const ask = (body: unknown) =>
  new Request('https://server/api/loops', { method: 'POST', body: JSON.stringify(body) });
const good = { latitude: 12.34567, longitude: 1.23456, distanceMeters: 3000 };

afterEach(() => vi.restoreAllMocks());

test('returns different loops with their surroundings', async () => {
  const { handle } = setup();
  const response = await handle(ask(good));
  expect(response.status).toBe(200);
  expect(response.headers.get('cache-control')).toBe('no-store');
  const { loops } = await response.json();
  expect(loops).toHaveLength(4);
  expect(loops[0]).toMatchObject({ distanceMeters: 3000, surroundings: { lightingUnknown: 1 } });
});

test('rounds the start again, whatever the app sends', async () => {
  const { handle, services } = setup();
  await handle(ask(good));
  expect(services.fetchLoop).toHaveBeenCalledWith({ start: [1.235, 12.346], meters: 2700, seed: 1 });
});

test.each([
  {},
  { ...good, latitude: 91 },
  { ...good, longitude: 'x' },
  { ...good, distanceMeters: 500 },
  { ...good, distanceMeters: 20_000 },
])('refuses %j', async (body) => {
  const { handle, services } = setup();
  const response = await handle(ask(body));
  expect(response.status).toBe(400);
  expect(await response.json()).toEqual({ error: 'invalid-request' });
  expect(services.fetchLoop).not.toHaveBeenCalled();
});

test('refuses text that is not JSON', async () => {
  const { handle } = setup();
  const response = await handle(new Request('https://server', { method: 'POST', body: '{' }));
  expect(response.status).toBe(400);
});

test('leaves out loops with the wrong length', async () => {
  const { handle } = setup({
    fetchLoop: async ({ seed }: { seed: number }) => loopFor(seed, seed === 2 ? 29_302 : seed === 3 ? 1382 : 3000),
  });
  expect((await (await handle(ask(good))).json()).loops).toHaveLength(2);
});

test('still returns loops when the map data is missing', async () => {
  vi.spyOn(console, 'error').mockImplementation(() => {});
  const { handle } = setup({ fetchAreaMap: async () => Promise.reject(new Error('timeout')) });
  const { loops } = await (await handle(ask(good))).json();
  expect(loops[0].surroundings).toBeNull();
});

test('uses the loops that worked when some requests fail', async () => {
  const { handle } = setup({
    fetchLoop: async ({ seed }: { seed: number }) => {
      if (seed > 1) throw new ServiceError('busy');
      return loopFor(seed);
    },
  });
  expect((await (await handle(ask(good))).json()).loops).toHaveLength(1);
});

test.each([
  ['no-street-nearby', 404],
  ['busy', 429],
  ['daily-limit', 503],
  ['unavailable', 502],
] as const)('passes on %s', async (problem, status) => {
  vi.spyOn(console, 'error').mockImplementation(() => {});
  const { handle } = setup({ fetchLoop: async () => Promise.reject(new ServiceError(problem)) });
  const response = await handle(ask(good));
  expect(response.status).toBe(status);
  expect(await response.json()).toEqual({ error: problem });
});

test('says when no loop has the right length', async () => {
  const { handle } = setup({ fetchLoop: async () => loopFor(1, 30_000) });
  expect(await (await handle(ask(good))).json()).toEqual({ error: 'no-loops' });
});

test('never logs where someone is', async () => {
  const log = vi.spyOn(console, 'error').mockImplementation(() => {});
  const { handle } = setup({
    fetchLoop: async () => Promise.reject(new Error('failed at 1.235,12.346')),
  });
  expect((await handle(ask(good))).status).toBe(502);
  expect(JSON.stringify(log.mock.calls)).not.toMatch(/1\.23|12\.34/);
});
