import { createSupabaseBackend } from '../supabaseBackend';

const URL_BASE = 'https://project.supabase.test';
const session = (expiresIn = 3600) => ({
  access_token: 'access',
  refresh_token: 'refresh',
  token_type: 'bearer',
  expires_in: expiresIn,
  expires_at: Math.floor(Date.now() / 1000) + expiresIn,
  user: { id: 'me', aud: 'authenticated', app_metadata: {}, user_metadata: {}, created_at: '' },
});

type Answer = { status?: number; body?: unknown } | 'offline';
const setup = (answers: Record<string, Answer>) => {
  const requests: { path: string; method: string; body: unknown; headers: Headers }[] = [];
  const stored = new Map<string, string>();
  const storage = {
    getItem: async (key: string) => stored.get(key) ?? null,
    setItem: async (key: string, value: string) => void stored.set(key, value),
    removeItem: async (key: string) => void stored.delete(key),
  };
  const fetch = async (input: unknown, init: RequestInit = {}) => {
    const path = String(input).replace(URL_BASE, '');
    requests.push({
      path,
      method: init.method ?? 'GET',
      body: init.body ? JSON.parse(String(init.body)) : undefined,
      headers: new Headers(init.headers),
    });
    const key = Object.keys(answers).find((start) => path.startsWith(start));
    const answer = key ? answers[key] : undefined;
    if (!answer) throw new Error(`Unexpected request: ${path}`);
    if (answer === 'offline') throw new TypeError('Network request failed');
    const { status = 200, body } = answer;
    return new Response(status === 204 ? null : JSON.stringify(body), {
      status,
      headers: { 'content-type': 'application/json' },
    });
  };
  const backend = createSupabaseBackend({ url: URL_BASE, key: 'sb_publishable_test', storage, fetch });
  return { backend, requests, stored };
};
const SIGN_IN = { '/auth/v1/token?grant_type=id_token': { body: session() } };

test('makes no request before someone signs in', async () => {
  const { backend, requests } = setup({});
  expect(await backend.getUserId()).toBeNull();
  expect(requests).toEqual([]);
});

test('sends the Google token with the nonce and remembers the person', async () => {
  const { backend, requests, stored } = setup(SIGN_IN);
  await backend.signIn('id-token', 'nonce');
  expect(requests[0].body).toMatchObject({ provider: 'google', id_token: 'id-token', nonce: 'nonce' });
  expect(await backend.getUserId()).toBe('me');
  expect(stored.size).toBe(1);
});

test('reads and saves the profile as the signed-in person', async () => {
  const { backend, requests } = setup({
    ...SIGN_IN,
    // A newer version of the app may know more sports.
    '/rest/v1/profiles?select': { body: [{ display_name: 'Asha', username: 'asha', sports: ['swim', 'walk'] }] },
    '/rest/v1/profiles': { status: 201, body: null },
  });
  await backend.signIn('id-token', 'nonce');
  expect(await backend.getProfile('me')).toEqual({ name: 'Asha', username: 'asha', sports: ['walk'] });
  await backend.saveProfile('me', { name: 'Asha M' });
  await backend.saveProfile('me', { name: 'Asha M', username: null, sports: ['ride'] });
  const [, read, first, second] = requests;
  expect(read.path).toContain('id=eq.me');
  expect(read.headers.get('authorization')).toBe('Bearer access');
  // What did not change is not sent, so it cannot be lost.
  expect(first).toMatchObject({ method: 'POST' });
  expect(first.body).toEqual({ id: 'me', display_name: 'Asha M' });
  expect(second.body).toEqual({ id: 'me', display_name: 'Asha M', username: null, sports: ['ride'] });
});

test('a new person has no profile', async () => {
  const { backend } = setup({ ...SIGN_IN, '/rest/v1/profiles?select': { body: [] } });
  await backend.signIn('id-token', 'nonce');
  expect(await backend.getProfile('me')).toBeNull();
});

test('says when a username is taken', async () => {
  const { backend } = setup({
    '/rest/v1/profiles': { status: 409, body: { code: '23505', message: 'duplicate key' } },
  });
  await expect(backend.saveProfile('me', { name: 'Asha', username: 'ben' })).rejects.toMatchObject({
    problem: 'username-taken',
  });
});

test('deletes the account and then forgets it on this phone', async () => {
  const { backend, requests, stored } = setup({
    ...SIGN_IN,
    '/rest/v1/rpc/delete_account': { status: 204 },
    '/auth/v1/logout': { status: 403, body: { code: 'user_not_found', message: 'gone' } },
  });
  await backend.signIn('id-token', 'nonce');
  await backend.deleteAccount();
  await backend.signOut();
  expect(requests[1].path).toBe('/rest/v1/rpc/delete_account');
  expect(stored.size).toBe(0);
  expect(await backend.getUserId()).toBeNull();
});

test('tells a missing connection from other failures', async () => {
  const { backend } = setup({
    '/auth/v1/token?grant_type=id_token': { status: 400, body: { message: 'bad token' } },
    '/rest/v1/profiles?select': 'offline',
    '/rest/v1/rpc': { status: 403, body: { code: '42501', message: 'permission denied' } },
  });
  await expect(backend.signIn('id-token', 'nonce')).rejects.toMatchObject({ problem: 'failed' });
  await expect(backend.getProfile('me')).rejects.toMatchObject({ problem: 'offline' });
  await expect(backend.deleteAccount()).rejects.toMatchObject({ problem: 'failed' });
});

test('signing in without a connection is reported as such', async () => {
  const { backend } = setup({ '/auth/v1/token': 'offline' });
  await expect(backend.signIn('id-token', 'nonce')).rejects.toMatchObject({ problem: 'offline' });
});

describe('an expired sign-in', () => {
  // The clock stands still, so waiting for a retry would never end.
  beforeEach(() => jest.useFakeTimers());
  afterEach(() => jest.useRealTimers());

  const RENEW = '/auth/v1/token?grant_type=refresh_token';
  const expired = async (answers: Record<string, Answer>) => {
    const all: Record<string, Answer> = {
      '/auth/v1/token?grant_type=id_token': { body: session(-10) },
      '/rest/v1/profiles?select': { body: [{ display_name: 'Asha', username: null, sports: [] }] },
      ...answers,
    };
    const context = setup(all);
    await context.backend.signIn('id-token', 'nonce');
    context.requests.length = 0;
    return { ...context, answers: all };
  };

  test.each<[string, Answer]>([
    ['without a connection', 'offline'],
    ['when the server is down', { status: 503, body: {} }],
  ])('says so at once %s, and stays signed in', async (_, answer) => {
    const { backend, stored } = await expired({ [RENEW]: answer });
    await expect(backend.getUserId()).rejects.toMatchObject({ problem: 'offline' });
    await expect(backend.getProfile('me')).rejects.toMatchObject({ problem: 'offline' });
    await expect(backend.signOut()).rejects.toMatchObject({ problem: 'offline' });
    expect(stored.size).toBe(1);
  });

  test('works again as soon as the connection is back', async () => {
    const { backend, answers, requests } = await expired({ [RENEW]: 'offline' });
    await expect(backend.getUserId()).rejects.toMatchObject({ problem: 'offline' });
    answers[RENEW] = { body: { ...session(), access_token: 'renewed' } };
    expect(await backend.getUserId()).toBe('me');
    expect(await backend.getProfile('me')).toMatchObject({ name: 'Asha' });
    expect(requests.at(-1)?.headers.get('authorization')).toBe('Bearer renewed');
  });

  test('an action reported as failed is not carried out later', async () => {
    const { backend, answers, requests } = await expired({
      [RENEW]: 'offline',
      '/rest/v1/shared_walks': { status: 204 },
    });
    await expect(backend.unshareAll('me')).rejects.toMatchObject({ problem: 'offline' });
    answers[RENEW] = { body: session() };
    await jest.advanceTimersByTimeAsync(60_000);
    expect(requests.map(({ path }) => path)).toEqual([RENEW]);
  });

  test('a sign-in that the server refuses is forgotten', async () => {
    const { backend, stored } = await expired({
      [RENEW]: { status: 400, body: { code: 'refresh_token_not_found', message: 'gone' } },
    });
    await expect(backend.getUserId()).rejects.toMatchObject({ problem: 'failed' });
    expect(stored.size).toBe(0);
    expect(await backend.getUserId()).toBeNull();
  });
});

describe('friends', () => {
  test('lists friends and blocked people by name', async () => {
    const { backend } = setup({
      ...SIGN_IN,
      '/rest/v1/friendships?select': { body: [{ person_a: 'ben', person_b: 'me' }, { person_a: 'me', person_b: 'zoe' }] },
      '/rest/v1/profiles?select': {
        body: [
          { id: 'zoe', display_name: 'Asha', username: 'asha', sports: ['hike'] },
          { id: 'me', display_name: 'Me', username: null, sports: [] },
          { id: 'eve', display_name: 'Eve', username: null, sports: [] },
          { id: 'ben', display_name: 'Ben', username: null, sports: [] },
        ],
      },
    });
    await backend.signIn('id-token', 'nonce');
    expect(await backend.listPeople('me')).toEqual({
      friends: [
        { id: 'zoe', name: 'Asha', username: 'asha', sports: ['hike'] },
        { id: 'ben', name: 'Ben', username: null, sports: [] },
      ],
      blocked: [{ id: 'eve', name: 'Eve', username: null, sports: [] }],
    });
  });

  test('sends a typed code without spaces and dashes', async () => {
    const { backend, requests } = setup({ '/rest/v1/rpc/accept_invite': { status: 204 } });
    await backend.acceptInvite(' abcde-fghjk ');
    expect(requests[0].body).toEqual({ invite_code: 'ABCDEFGHJK' });
  });

  test('explains a code that does not work', async () => {
    const { backend } = setup({
      '/rest/v1/rpc/accept_invite': { status: 400, body: { code: 'P0001', message: 'invite not valid' } },
    });
    await expect(backend.acceptInvite('X')).rejects.toMatchObject({ problem: 'invite-not-valid' });
  });

  test('creates codes, blocks and unblocks', async () => {
    const { backend, requests } = setup({
      '/rest/v1/rpc/create_invite': { body: 'ABCDEFGHJK' },
      '/rest/v1/rpc/block_person': { status: 204 },
      '/rest/v1/blocks': { status: 204 },
    });
    expect(await backend.createInvite()).toBe('ABCDEFGHJK');
    await backend.block('eve');
    await backend.unblock('eve');
    expect(requests[1].body).toEqual({ person: 'eve' });
    expect(requests[2]).toMatchObject({ method: 'DELETE', path: '/rest/v1/blocks?blocked=eq.eve' });
  });

  test.each([['zoe', 'me', 'zoe'], ['ben', 'ben', 'me']])('removes only the friendship with %s', async (friend, a, b) => {
    const { backend, requests } = setup({ '/rest/v1/friendships': { status: 204 } });
    await backend.removeFriend('me', friend);
    expect(requests[0]).toMatchObject({
      method: 'DELETE',
      path: `/rest/v1/friendships?person_a=eq.${a}&person_b=eq.${b}`,
    });
  });
});

describe('shared walks', () => {
  const lines = [[{ latitude: 28.5, longitude: 77.1 }, { latitude: 28.6, longitude: 77.2 }]];
  const row = { id: 'walk', owner: 'me', sport: 'ride', walked_on: '2026-12-23', distance_m: 2500, duration_s: 1800 };
  const walk = { id: 'walk', ownerId: 'me', sport: 'ride', walkedOn: '2026-12-23', distanceMeters: 2500, durationSeconds: 1800 };

  test('sends exactly the prepared walk', async () => {
    const { backend, requests } = setup({ '/rest/v1/shared_walks': { status: 201, body: null } });
    await backend.shareWalk('me', 'walk', { sport: 'ride', walkedOn: '2026-12-23', distanceMeters: 2500, durationSeconds: 1800, lines });
    expect(requests).toHaveLength(1);
    expect(requests[0]).toMatchObject({ method: 'POST' });
    expect(requests[0].body).toEqual({ ...row, route: [[[77.1, 28.5], [77.2, 28.6]]] });
  });

  test('sending the same walk again after a lost answer is fine', async () => {
    const { backend } = setup({ '/rest/v1/shared_walks': { status: 409, body: { code: '23505', message: 'duplicate key' } } });
    await backend.shareWalk('me', 'walk', { sport: 'ride', walkedOn: '2026-12-23', distanceMeters: 1, durationSeconds: 1, lines: [] });
  });

  test('says when there is no more room', async () => {
    const { backend } = setup({
      '/rest/v1/shared_walks': { status: 400, body: { code: 'P0001', message: 'too many shared walks' } },
    });
    await expect(
      backend.shareWalk('me', 'walk', { sport: 'ride', walkedOn: '2026-12-23', distanceMeters: 1, durationSeconds: 1, lines: [] }),
    ).rejects.toMatchObject({ problem: 'sharing-full' });
  });

  test('lists the latest walks without their routes', async () => {
    const { backend, requests } = setup({ '/rest/v1/shared_walks?select': { body: [row] } });
    expect(await backend.listSharedWalks()).toEqual([walk]);
    expect(requests[0].path).not.toContain('route');
    expect(requests[0].path).toContain('order=walked_on.desc');
    expect(requests[0].path).toContain('limit=50');
  });

  test('opens one walk with its route', async () => {
    const { backend } = setup({
      '/rest/v1/shared_walks?select': { body: [{ ...row, route: [[[77.1, 28.5], [77.2, 28.6]]] }] },
    });
    expect(await backend.getSharedWalk('walk')).toEqual({ ...walk, lines });
  });

  test('a walk that is no longer shared', async () => {
    const { backend } = setup({ '/rest/v1/shared_walks?select': { body: [] } });
    expect(await backend.getSharedWalk('walk')).toBeNull();
  });

  test('stops sharing one walk, or all of mine', async () => {
    const { backend, requests } = setup({ '/rest/v1/shared_walks': { status: 204 } });
    await backend.unshareWalk('walk');
    await backend.unshareAll('me');
    expect(requests.map(({ method, path }) => [method, path])).toEqual([
      ['DELETE', '/rest/v1/shared_walks?id=eq.walk'],
      ['DELETE', '/rest/v1/shared_walks?owner=eq.me'],
    ]);
  });
});

describe('leaderboard', () => {
  test('shows this week, and whether I take part', async () => {
    const { backend } = setup({
      '/rest/v1/weekly_distances?select': {
        body: [
          { owner: 'me', week_start: '2026-12-14', distance_m: 9000 },
          { owner: 'ben', week_start: '2026-12-21', distance_m: 5000 },
          { owner: 'zoe', week_start: '2026-12-21', distance_m: 7000 },
        ],
      },
    });
    expect(await backend.readWeek('me', '2026-12-21')).toEqual({
      joined: true,
      entries: [{ personId: 'zoe', distanceMeters: 7000 }, { personId: 'ben', distanceMeters: 5000 }],
    });
    expect((await backend.readWeek('eve', '2026-12-21')).joined).toBe(false);
  });

  test('saves only the current week', async () => {
    const { backend, requests } = setup({ '/rest/v1/weekly_distances': { status: 204 } });
    await backend.saveWeek('me', '2026-12-21', 5200);
    expect(requests[0]).toMatchObject({
      method: 'POST',
      body: { owner: 'me', week_start: '2026-12-21', distance_m: 5200 },
    });
    expect(requests[1]).toMatchObject({
      method: 'DELETE',
      path: '/rest/v1/weekly_distances?owner=eq.me&week_start=neq.2026-12-21',
    });
  });

  test('leaving removes my numbers', async () => {
    const { backend, requests } = setup({ '/rest/v1/weekly_distances': { status: 204 } });
    await backend.leaveLeaderboard('me');
    expect(requests[0]).toMatchObject({ method: 'DELETE', path: '/rest/v1/weekly_distances?owner=eq.me' });
  });
});
