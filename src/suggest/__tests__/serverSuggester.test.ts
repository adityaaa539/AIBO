import { createServerSuggester } from '../serverSuggester';

const request = {
  start: { latitude: 12.34567, longitude: 1.23456 },
  distanceMeters: 3000,
  timeOfDay: 'morning' as const,
};
const loops = [
  {
    line: [
      [1.2, 12.3],
      [1.3, 12.4],
    ],
    distanceMeters: 3100,
    surroundings: null,
  },
];
const server = (status: number, body: string) => {
  const send = jest.fn<Promise<unknown>, [string, { body: string }]>(async () => ({
    ok: status < 400,
    status,
    json: async () => JSON.parse(body) as unknown,
  }));
  return { send, suggester: createServerSuggester('https://server', send as unknown as typeof fetch) };
};

test('sends only a rounded start and the distance', async () => {
  const { send, suggester } = server(200, JSON.stringify({ loops }));
  await suggester.suggest(request);
  expect(send.mock.calls[0][0]).toBe('https://server/api/loops');
  expect(JSON.parse(send.mock.calls[0][1].body)).toEqual({
    latitude: 12.346,
    longitude: 1.235,
    distanceMeters: 3000,
  });
});

test('returns loops with places the map can draw', async () => {
  const { suggester } = server(200, JSON.stringify({ loops }));
  const result = await suggester.suggest(request);
  expect(result).toMatchObject({ kind: 'loops', loops: [{ distanceMeters: 3100 }] });
  expect(result.kind === 'loops' && result.loops[0].line[0]).toEqual({ latitude: 12.3, longitude: 1.2 });
});

test('changing the time of day does not use up another search', async () => {
  const { send, suggester } = server(200, JSON.stringify({ loops }));
  await suggester.suggest(request);
  await suggester.suggest({ ...request, timeOfDay: 'evening' });
  expect(send).toHaveBeenCalledTimes(1);
  await suggester.suggest({ ...request, distanceMeters: 4000 });
  expect(send).toHaveBeenCalledTimes(2);
});

test.each([
  [404, '{"error":"no-street-nearby"}', 'no-street-nearby'],
  [404, '{"error":"no-loops"}', 'no-loops'],
  [503, '{"error":"daily-limit"}', 'daily-limit'],
  [429, 'Too many requests', 'busy'],
  [500, 'oops', 'unavailable'],
  [502, '{"error":"something new"}', 'unavailable'],
  [200, '{}', 'unavailable'],
  [200, '<html>', 'unavailable'],
])('status %i with %s means %s', async (status, body, problem) => {
  const { suggester } = server(status, body);
  expect(await suggester.suggest(request)).toEqual({ kind: 'problem', problem });
});

test('says when there is no connection, and tries again next time', async () => {
  const send = jest.fn().mockRejectedValue(new TypeError('Network request failed'));
  const suggester = createServerSuggester('https://server', send);
  expect(await suggester.suggest(request)).toEqual({ kind: 'problem', problem: 'offline' });
  await suggester.suggest(request);
  expect(send).toHaveBeenCalledTimes(2);
});
