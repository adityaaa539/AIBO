import { parquetWriteBuffer } from 'hyparquet-writer';
import { expect, test, vi } from 'vitest';

import { fetchAreaMap, fetchLoop } from '../src/heigit.js';
import { at, square } from './helpers.js';

const start = at(0, 0);
const answer = (status: number, body: unknown, headers = {}) =>
  vi.fn(async () => new Response(JSON.stringify(body), { status, headers })) as unknown as typeof fetch;
const loopAnswer = {
  features: [{ geometry: { coordinates: square(0, 0, 700) } }],
};

test('asks for a loop in the format the live service accepts', async () => {
  const send = answer(200, loopAnswer);
  const loop = await fetchLoop({ start, meters: 2700, seed: 4 }, { key: 'k', fetch: send });
  expect(loop.distanceMeters).toBeCloseTo(2800, -2);
  const [url, init] = vi.mocked(send).mock.calls[0] as [string, RequestInit];
  expect(url).toMatch(/^https:\/\/api\.heigit\.org\/openrouteservice\//);
  expect(new Headers(init.headers).get('Authorization')).toBe('k');
  expect(JSON.parse(String(init.body))).toEqual({
    coordinates: [start],
    instructions: false,
    options: { round_trip: { length: 2700, points: 3, seed: 4 } },
  });
});

test.each([
  ['no-street-nearby', 404, { error: { code: 2010 } }, {}],
  ['busy', 429, { error: 'Rate Limit Exceeded' }, {}],
  ['daily-limit', 403, {}, { 'x-ratelimit-remaining': '0' }],
  ['unavailable', 403, {}, {}],
  ['unavailable', 500, {}, {}],
  ['unavailable', 200, { unexpected: true }, {}],
])('reports %s for status %i', async (problem, status, body, headers) => {
  const send = answer(status, body, headers);
  await expect(fetchLoop({ start, meters: 1, seed: 1 }, { key: 'k', fetch: send })).rejects.toMatchObject({
    problem,
  });
});

test('reads streets and green areas, and drops the names of map editors', async () => {
  const geom = (g: unknown) => JSON.stringify(g);
  const rows = [
    [{ highway: 'primary', lit: 'yes' }, { type: 'LineString', coordinates: [at(0, 0), at(9, 0)] }],
    [{ highway: 'path', lit: 'no' }, { type: 'LineString', coordinates: [at(0, 0), at(9, 0)] }],
    [{ highway: 'path', lit: 'sunset-sunrise' }, { type: 'LineString', coordinates: [at(0, 0), at(9, 0)] }],
    [{ highway: 'steps' }, { type: 'LineString', coordinates: [at(0, 0), at(9, 0)] }],
    [{ leisure: 'park' }, { type: 'Polygon', coordinates: [square(0, 0, 50)] }],
    [{ natural: 'water' }, { type: 'MultiPolygon', coordinates: [[square(0, 0, 5)], [square(9, 0, 5)]] }],
  ] as const;
  const file = parquetWriteBuffer({
    columnData: [
      { name: 'user_name', data: rows.map(() => 'someone'), type: 'STRING' },
      { name: 'tags', data: rows.map(([tags]) => tags), type: 'JSON' },
      { name: 'geom', data: rows.map(([, g]) => JSON.parse(geom(g))), type: 'JSON' },
    ],
  });
  const send = vi.fn(async () => new Response(file)) as unknown as typeof fetch;
  const map = await fetchAreaMap([square(0, 0, 700)], { key: 'k', fetch: send, now: Date.parse('2026-12-23') });
  expect(map.streets.map((s) => [s.main, s.lighting])).toEqual([
    [true, 'lit'],
    [false, 'unlit'],
    [false, 'lit'],
    [false, 'unknown'],
  ]);
  expect(map.green).toHaveLength(3);
  expect(JSON.stringify(map)).not.toContain('someone');
  const body = JSON.parse(String((vi.mocked(send).mock.calls[0][1] as RequestInit).body));
  expect(body.time).toBe('2026-12-21');
  const [west, , east] = body.aoi;
  expect((east - west) * 111_320).toBeCloseTo(800, -1);
});
