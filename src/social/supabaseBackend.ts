import { createClient, isAuthRetryableFetchError } from '@supabase/supabase-js';

import { SocialError, type SocialBackend } from './types';

interface Options {
  url: string;
  /** The publishable key. It is meant to be public: the database rules decide who sees what. */
  key: string;
  /** Keeps the sign-in between app starts. */
  storage: {
    getItem(key: string): Promise<string | null>;
    setItem(key: string, value: string): Promise<void>;
    removeItem(key: string): Promise<void>;
  };
  fetch?: typeof fetch;
}

function checkAuth(error: unknown) {
  if (error) throw new SocialError(isAuthRetryableFetchError(error) ? 'offline' : 'failed', error);
}

/** Status 0 means that no answer came back. */
function checkData({ error, status }: { error: unknown; status: number }) {
  if (error) throw new SocialError(status === 0 ? 'offline' : 'failed', error);
}

export function createSupabaseBackend({ url, key, storage, fetch }: Options): SocialBackend {
  const client = createClient(url, key, {
    auth: {
      storage,
      persistSession: true,
      detectSessionInUrl: false,
      // An expired sign-in is renewed when it is needed, not in the background during a walk.
      autoRefreshToken: false,
    },
    global: { fetch },
    // Say at once that there is no connection. The person can try again.
    db: { retry: false },
  });

  return {
    async getUserId() {
      const { data, error } = await client.auth.getSession();
      checkAuth(error);
      return data.session?.user.id ?? null;
    },

    async signIn(idToken, nonce) {
      const { error } = await client.auth.signInWithIdToken({ provider: 'google', token: idToken, nonce });
      checkAuth(error);
    },

    async signOut() {
      const { error } = await client.auth.signOut({ scope: 'local' });
      checkAuth(error);
    },

    async getName(userId) {
      const result = await client.from('profiles').select('display_name').eq('id', userId).maybeSingle();
      checkData(result);
      return result.data?.display_name ?? null;
    },

    async saveName(userId, name) {
      checkData(await client.from('profiles').upsert({ id: userId, display_name: name }));
    },

    async deleteAccount() {
      checkData(await client.rpc('delete_account'));
    },
  };
}
