import { createAccount, tidyName } from '../account';
import { SocialError, type GoogleResult, type SocialBackend } from '../types';

const token: GoogleResult = { kind: 'token', idToken: 'id-token', nonce: 'nonce' };

const setup = ({ signedIn = false, name = null as string | null, google = token as GoogleResult } = {}) => {
  const server = { userId: signedIn ? 'me' : null, name };
  const backend = {
    getUserId: jest.fn(async () => server.userId),
    signIn: jest.fn(async () => void (server.userId = 'me')),
    signOut: jest.fn(async () => void (server.userId = null)),
    getName: jest.fn(async () => server.name),
    saveName: jest.fn(async (_id: string, next: string) => void (server.name = next)),
    deleteAccount: jest.fn(async () => void (server.name = null)),
  } satisfies SocialBackend;
  const googleSignIn = { signIn: jest.fn(async () => google), signOut: jest.fn(async () => {}) };
  return { backend, google: googleSignIn, account: createAccount({ backend, google: googleSignIn }) };
};
beforeEach(() => void jest.spyOn(console, 'warn').mockImplementation(() => {}));

test('asks the server nothing about a person who is not signed in', async () => {
  const { account, backend } = setup();
  expect(account.getState()).toEqual({ kind: 'checking' });
  await account.refresh();
  expect(account.getState()).toEqual({ kind: 'signed-out' });
  expect(backend.getName).not.toHaveBeenCalled();
});

test('signs in with the token and nonce from Google, then asks for a name', async () => {
  const { account, backend } = setup();
  const seen = jest.fn();
  account.subscribe(seen);
  expect(await account.signIn()).toBeNull();
  expect(backend.signIn).toHaveBeenCalledWith('id-token', 'nonce');
  expect(account.getState()).toEqual({ kind: 'unnamed' });
  expect(await account.saveName('  Asha   M ')).toBeNull();
  expect(backend.saveName).toHaveBeenCalledWith('me', 'Asha M');
  expect(account.getState()).toEqual({ kind: 'ready', userId: 'me', name: 'Asha M' });
  expect(seen).toHaveBeenCalled();
});

test('someone who comes back keeps the name', async () => {
  const { account } = setup({ name: 'Asha' });
  await account.signIn();
  expect(account.getState()).toEqual({ kind: 'ready', userId: 'me', name: 'Asha' });
});

test('closing the Google window is not a problem', async () => {
  const { account, backend } = setup({ google: { kind: 'cancelled' } });
  await account.refresh();
  expect(await account.signIn()).toBeNull();
  expect(backend.signIn).not.toHaveBeenCalled();
  expect(account.getState()).toEqual({ kind: 'signed-out' });
});

test('reports what went wrong and stays signed out', async () => {
  const { account } = setup({ google: { kind: 'problem', problem: 'no-account' } });
  await account.refresh();
  expect(await account.signIn()).toBe('no-account');
  const other = setup();
  other.backend.signIn.mockRejectedValue(new SocialError('offline'));
  await other.account.refresh();
  expect(await other.account.signIn()).toBe('offline');
  expect(other.account.getState()).toEqual({ kind: 'signed-out' });
});

test('without a connection a signed-in person is not shown as signed out', async () => {
  const { account, backend } = setup({ signedIn: true, name: 'Asha' });
  backend.getName.mockRejectedValueOnce(new SocialError('offline'));
  await account.refresh();
  expect(account.getState()).toEqual({ kind: 'unreachable', problem: 'offline' });
  await account.refresh();
  expect(account.getState()).toMatchObject({ kind: 'ready' });
});

test('signing out also forgets the Google choice', async () => {
  const { account, google } = setup({ signedIn: true, name: 'Asha' });
  await account.refresh();
  expect(await account.signOut()).toBeNull();
  expect(google.signOut).toHaveBeenCalled();
  expect(account.getState()).toEqual({ kind: 'signed-out' });
});

test('deleting the account removes it on the server first', async () => {
  const { account, backend } = setup({ signedIn: true, name: 'Asha' });
  await account.refresh();
  backend.deleteAccount.mockRejectedValueOnce(new SocialError('offline'));
  expect(await account.deleteAccount()).toBe('offline');
  expect(backend.signOut).not.toHaveBeenCalled();
  expect(account.getState()).toMatchObject({ kind: 'ready' });
  expect(await account.deleteAccount()).toBeNull();
  expect(account.getState()).toEqual({ kind: 'signed-out' });
});

test('an account that is deleted counts as deleted even if signing out then fails', async () => {
  const { account, backend } = setup({ signedIn: true, name: 'Asha' });
  await account.refresh();
  backend.signOut.mockRejectedValue(new SocialError('offline'));
  expect(await account.deleteAccount()).toBeNull();
  expect(account.getState()).toEqual({ kind: 'signed-out' });
});

test.each([
  ['Asha', 'Asha'],
  [' two\nlines ', 'two lines'],
  ['🚶'.repeat(30), '🚶'.repeat(30)],
  ['x'.repeat(31), null],
  ['   ', null],
])('tidyName(%j)', (input, expected) => {
  expect(tidyName(input)).toBe(expected);
});
