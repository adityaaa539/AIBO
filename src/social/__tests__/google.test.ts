import { createGoogleSignIn } from '../google';

const failing = (code: string, message = '') => ({
  signIn: async () => Promise.reject(Object.assign(new Error(message), { code })),
  signOut: async () => {},
});
beforeEach(() => void jest.spyOn(console, 'warn').mockImplementation(() => {}));

test('passes on token and nonce', async () => {
  const native = { signIn: jest.fn(async () => ({ idToken: 'token', nonce: 'nonce' })), signOut: async () => {} };
  expect(await createGoogleSignIn(native, 'web-id').signIn()).toEqual({ kind: 'token', idToken: 'token', nonce: 'nonce' });
  expect(native.signIn).toHaveBeenCalledWith('web-id');
});

test('without the module there is no Google sign-in', async () => {
  const google = createGoogleSignIn(null, 'web-id');
  expect(await google.signIn()).toEqual({ kind: 'problem', problem: 'no-google' });
  await google.signOut();
});

test.each([
  ['CANCELLED', { kind: 'cancelled' }],
  ['NO_ACCOUNT', { kind: 'problem', problem: 'no-account' }],
  ['NO_GOOGLE', { kind: 'problem', problem: 'no-google' }],
  ['FAILED', { kind: 'problem', problem: 'failed' }],
  ['ERR_OTHER', { kind: 'problem', problem: 'failed' }],
])('%s', async (code, expected) => {
  expect(await createGoogleSignIn(failing(code), 'web-id').signIn()).toEqual(expected);
});

test('a wrong set-up that Google reports as cancelled is not hidden', async () => {
  const google = createGoogleSignIn(failing('CANCELLED', '[16] Account reauth failed.'), 'web-id');
  expect(await google.signIn()).toEqual({ kind: 'problem', problem: 'failed' });
});
