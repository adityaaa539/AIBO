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

test('reads and saves the name as the signed-in person', async () => {
  const { backend, requests } = setup({
    ...SIGN_IN,
    '/rest/v1/profiles?select': { body: [{ display_name: 'Asha' }] },
    '/rest/v1/profiles': { status: 201, body: null },
  });
  await backend.signIn('id-token', 'nonce');
  expect(await backend.getName('me')).toBe('Asha');
  await backend.saveName('me', 'Asha M');
  const [, read, save] = requests;
  expect(read.path).toContain('id=eq.me');
  expect(read.headers.get('authorization')).toBe('Bearer access');
  expect(save).toMatchObject({ method: 'POST', body: { id: 'me', display_name: 'Asha M' } });
});

test('a new person has no name', async () => {
  const { backend } = setup({ ...SIGN_IN, '/rest/v1/profiles?select': { body: [] } });
  await backend.signIn('id-token', 'nonce');
  expect(await backend.getName('me')).toBeNull();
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
  await expect(backend.getName('me')).rejects.toMatchObject({ problem: 'offline' });
  await expect(backend.deleteAccount()).rejects.toMatchObject({ problem: 'failed' });
});

test('signing in without a connection is reported as such', async () => {
  const { backend } = setup({ '/auth/v1/token': 'offline' });
  await expect(backend.signIn('id-token', 'nonce')).rejects.toMatchObject({ problem: 'offline' });
});

describe('friends', () => {
  test('lists friends and blocked people by name', async () => {
    const { backend } = setup({
      ...SIGN_IN,
      '/rest/v1/friendships?select': { body: [{ person_a: 'ben', person_b: 'me' }, { person_a: 'me', person_b: 'zoe' }] },
      '/rest/v1/profiles?select': {
        body: [
          { id: 'zoe', display_name: 'Asha' },
          { id: 'me', display_name: 'Me' },
          { id: 'eve', display_name: 'Eve' },
          { id: 'ben', display_name: 'Ben' },
        ],
      },
    });
    await backend.signIn('id-token', 'nonce');
    expect(await backend.listPeople('me')).toEqual({
      friends: [{ id: 'zoe', name: 'Asha' }, { id: 'ben', name: 'Ben' }],
      blocked: [{ id: 'eve', name: 'Eve' }],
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
