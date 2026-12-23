import type { NativeGoogleSignIn } from '../../modules/google-sign-in';

import type { GoogleResult, GoogleSignIn } from './types';

const RESULTS: Record<string, GoogleResult> = {
  CANCELLED: { kind: 'cancelled' },
  NO_ACCOUNT: { kind: 'problem', problem: 'no-account' },
  NO_GOOGLE: { kind: 'problem', problem: 'no-google' },
};

export function createGoogleSignIn(native: NativeGoogleSignIn | null, webClientId: string): GoogleSignIn {
  return {
    async signIn() {
      if (!native) return { kind: 'problem', problem: 'no-google' };
      try {
        return { kind: 'token', ...(await native.signIn(webClientId)) };
      } catch (error) {
        const { code = '', message = '' } = error as { code?: string; message?: string };
        // Google also says "cancelled" when the app is not registered correctly.
        const result = message.includes('[16]') ? undefined : RESULTS[code];
        if (result) return result;
        console.warn('Google sign-in failed', error);
        return { kind: 'problem', problem: 'failed' };
      }
    },
    async signOut() {
      await native?.signOut();
    },
  };
}
