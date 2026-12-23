import {
  SocialError,
  type GoogleProblem,
  type GoogleSignIn,
  type SocialBackend,
  type SocialProblem,
} from './types';

export type AccountState =
  /** Not looked up yet. */
  | { kind: 'checking' }
  | { kind: 'signed-out' }
  /** Signed in, but no name chosen yet. */
  | { kind: 'unnamed' }
  | { kind: 'ready'; userId: string; name: string }
  /** Signed in, but the server did not answer. */
  | { kind: 'unreachable'; problem: SocialProblem };

export type AccountProblem = SocialProblem | GoogleProblem;

/** The actions answer with a problem to show, or null. */
export interface Account {
  getState(): AccountState;
  subscribe(listener: () => void): () => void;
  refresh(): Promise<void>;
  signIn(): Promise<AccountProblem | null>;
  saveName(name: string): Promise<AccountProblem | null>;
  signOut(): Promise<AccountProblem | null>;
  /** Removes everything on the server. Walks on the phone are not touched. */
  deleteAccount(): Promise<AccountProblem | null>;
}

const MAX_NAME_LENGTH = 30;

/** The name as it is saved, or null if it cannot be used. The database has the same rule. */
export function tidyName(input: string): string | null {
  const name = input.replace(/[\s\p{Cc}]+/gu, ' ').trim();
  const length = [...name].length;
  return length > 0 && length <= MAX_NAME_LENGTH ? name : null;
}

function problemOf(error: unknown): SocialProblem {
  console.warn('Account request failed', error);
  return error instanceof SocialError ? error.problem : 'failed';
}

async function attempt(action: () => Promise<void>): Promise<SocialProblem | null> {
  try {
    await action();
    return null;
  } catch (error) {
    return problemOf(error);
  }
}

export function createAccount({
  backend,
  google,
}: {
  backend: SocialBackend;
  google: GoogleSignIn;
}): Account {
  let state: AccountState = { kind: 'checking' };
  const listeners = new Set<() => void>();
  const setState = (next: AccountState) => {
    state = next;
    listeners.forEach((listener) => listener());
  };

  const load = async () => {
    try {
      const userId = await backend.getUserId();
      if (!userId) return setState({ kind: 'signed-out' });
      const name = await backend.getName(userId);
      setState(name === null ? { kind: 'unnamed' } : { kind: 'ready', userId, name });
    } catch (error) {
      setState({ kind: 'unreachable', problem: problemOf(error) });
    }
  };

  return {
    getState: () => state,
    subscribe(listener) {
      listeners.add(listener);
      return () => void listeners.delete(listener);
    },
    refresh: load,

    async signIn() {
      const result = await google.signIn();
      if (result.kind === 'cancelled') return null;
      if (result.kind === 'problem') return result.problem;
      const problem = await attempt(() => backend.signIn(result.idToken, result.nonce));
      if (!problem) await load();
      return problem;
    },

    async saveName(input) {
      const name = tidyName(input);
      if (!name) return 'failed';
      return attempt(async () => {
        const userId = await backend.getUserId();
        if (!userId) return setState({ kind: 'signed-out' });
        await backend.saveName(userId, name);
        setState({ kind: 'ready', userId, name });
      });
    },

    signOut: () =>
      attempt(async () => {
        await backend.signOut();
        await google.signOut();
        setState({ kind: 'signed-out' });
      }),

    async deleteAccount() {
      const problem = await attempt(backend.deleteAccount);
      if (problem) return problem;
      // The account is gone. What is left on this phone no longer opens anything.
      await attempt(backend.signOut);
      await attempt(google.signOut);
      setState({ kind: 'signed-out' });
      return null;
    },
  };
}
