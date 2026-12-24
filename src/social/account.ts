import type { Sport } from '@/domain/sports';

import { attempt, problemOf } from './attempt';
import type {
  GoogleProblem,
  GoogleSignIn,
  Profile,
  ProfileChanges,
  SocialBackend,
  SocialProblem,
} from './types';

export type AccountState =
  /** Not looked up yet. */
  | { kind: 'checking' }
  | { kind: 'signed-out' }
  /** Signed in, but no name chosen yet. */
  | { kind: 'unnamed' }
  | ({ kind: 'ready'; userId: string } & Profile)
  /** Signed in, but the server did not answer. */
  | { kind: 'unreachable'; problem: SocialProblem };

export type AccountProblem = SocialProblem | GoogleProblem;

/** The actions answer with a problem to show, or null. */
export interface Account {
  getState(): AccountState;
  subscribe(listener: () => void): () => void;
  refresh(): Promise<void>;
  signIn(): Promise<AccountProblem | null>;
  /** Takes the texts as typed. Parts that are left out stay as they are. An empty username removes it. */
  saveProfile(input: { name: string; username?: string; sports?: Sport[] }): Promise<AccountProblem | null>;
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

/** The username as it is saved, '' for none, or null if it cannot be used. The database has the same rule. */
export function tidyUsername(input: string): string | null {
  const username = input.trim().replace(/^@/, '').toLowerCase();
  return username === '' || /^[a-z0-9_]{3,20}$/.test(username) ? username : null;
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
      const profile = await backend.getProfile(userId);
      setState(profile ? { kind: 'ready', userId, ...profile } : { kind: 'unnamed' });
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

    async saveProfile(input) {
      const name = tidyName(input.name);
      const username = tidyUsername(input.username ?? '');
      if (!name || username === null) return 'failed';
      const changes: ProfileChanges = { name };
      if (input.username !== undefined) changes.username = username || null;
      if (input.sports) changes.sports = input.sports;
      const problem = await attempt(async () => {
        const userId = await backend.getUserId();
        if (userId) await backend.saveProfile(userId, changes);
      });
      if (!problem) await load();
      return problem;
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
