import { createClient, isAuthRetryableFetchError, type SupabaseClient } from '@supabase/supabase-js';

import { SPORTS, type Sport } from '@/domain/sports';
import type { Place } from '@/domain/types';

import {
  SocialError,
  type FriendsBackend,
  type Profile,
  type SharedWalkSummary,
  type SharingBackend,
  type SocialBackend,
  type SocialProblem,
} from './types';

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

/** What the functions in the database say, see supabase/migrations. */
const REFUSALS: Record<string, SocialProblem | undefined> = {
  'invite not valid': 'invite-not-valid',
  'too many shared walks': 'sharing-full',
};

/** Status 0 means that no answer came back. */
function checkData({ error, status }: { error: unknown; status: number }) {
  if (!error) return;
  const refusal = REFUSALS[(error as { message?: string }).message ?? ''];
  throw new SocialError(status === 0 ? 'offline' : (refusal ?? 'failed'), error);
}

interface ProfileRow {
  display_name: string;
  username: string | null;
  sports: string[];
}
const PROFILE_COLUMNS = 'display_name, username, sports';
const toProfile = (row: ProfileRow): Profile => ({
  name: row.display_name,
  username: row.username,
  sports: SPORTS.filter((sport) => row.sports.includes(sport)),
});

interface SharedWalkRow {
  id: string;
  owner: string;
  sport: Sport;
  walked_on: string;
  distance_m: number;
  duration_s: number;
}
const UNIQUE_VIOLATION = '23505';
const SUMMARY_COLUMNS = 'id, owner, sport, walked_on, distance_m, duration_s';
const toSummary = (row: SharedWalkRow): SharedWalkSummary => ({
  id: row.id,
  ownerId: row.owner,
  sport: row.sport,
  walkedOn: row.walked_on,
  distanceMeters: row.distance_m,
  durationSeconds: row.duration_s,
});
const toPlace = ([longitude, latitude]: [number, number]): Place => ({ latitude, longitude });

type Backend = SocialBackend & FriendsBackend & SharingBackend;

/**
 * Without a connection the library tries for 25 seconds to renew an expired sign-in, and then
 * repeats that failure for a minute even if the connection is back. So after the first failed try
 * this connection is given up: `lost` rejects, and nothing more is sent through it. The stored
 * sign-in stays, and a new connection can use it.
 */
function connect({ url, key, storage, fetch = globalThis.fetch }: Options) {
  let isLost = false;
  let giveUp: (error: SocialError) => void;
  const lost = new Promise<never>((_, reject) => (giveUp = reject));
  lost.catch(() => {});

  const watchedFetch: typeof fetch = async (input, init) => {
    if (isLost) throw new TypeError('This connection was given up');
    if (!String(input).includes('grant_type=refresh_token')) return fetch(input, init);
    const lose = (cause: unknown) => {
      isLost = true;
      giveUp(new SocialError('offline', cause));
    };
    try {
      const response = await fetch(input, init);
      if (response.status >= 500) lose(response.status);
      return response;
    } catch (error) {
      lose(error);
      throw error;
    }
  };

  const client = createClient(url, key, {
    auth: {
      storage,
      persistSession: true,
      detectSessionInUrl: false,
      // An expired sign-in is renewed when it is needed, not in the background during a walk.
      autoRefreshToken: false,
    },
    global: { fetch: watchedFetch },
    // Say at once that there is no connection. The person can try again.
    db: { retry: false },
  });
  return { backend: createBackend(client), lost, isLost: () => isLost };
}

export function createSupabaseBackend(options: Options): Backend {
  let connection = connect(options);
  const withConnection =
    (name: keyof Backend) =>
    (...args: unknown[]) => {
      if (connection.isLost()) connection = connect(options);
      const action = connection.backend[name] as (...args: unknown[]) => Promise<unknown>;
      return Promise.race([action(...args), connection.lost]);
    };
  const names = Object.keys(connection.backend) as (keyof Backend)[];
  return Object.fromEntries(names.map((name) => [name, withConnection(name)])) as unknown as Backend;
}

function createBackend(client: SupabaseClient): Backend {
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

    async getProfile(userId) {
      const result = await client.from('profiles').select(PROFILE_COLUMNS).eq('id', userId).maybeSingle();
      checkData(result);
      return result.data && toProfile(result.data as ProfileRow);
    },

    async saveProfile(userId, { name, username, sports }) {
      // Parts that are undefined are not sent, and keep their value.
      const result = await client
        .from('profiles')
        .upsert({ id: userId, display_name: name, username, sports });
      if (result.error?.code === UNIQUE_VIOLATION) throw new SocialError('username-taken', result.error);
      checkData(result);
    },

    async deleteAccount() {
      checkData(await client.rpc('delete_account'));
    },

    async listPeople(userId) {
      // The database only returns my own friendships, and the names of friends and people I blocked.
      const [friendships, profiles] = await Promise.all([
        client.from('friendships').select('person_a, person_b'),
        client.from('profiles').select(`id, ${PROFILE_COLUMNS}`),
      ]);
      checkData(friendships);
      checkData(profiles);
      const friendIds = new Set(friendships.data?.flatMap((pair) => [pair.person_a, pair.person_b]));
      const others = (profiles.data ?? [])
        .filter((profile) => profile.id !== userId)
        .map((profile) => ({ id: profile.id as string, ...toProfile(profile as ProfileRow) }))
        .sort((a, b) => a.name.localeCompare(b.name));
      return {
        friends: others.filter(({ id }) => friendIds.has(id)),
        blocked: others.filter(({ id }) => !friendIds.has(id)),
      };
    },

    async createInvite() {
      const result = await client.rpc('create_invite');
      checkData(result);
      return result.data as string;
    },

    async acceptInvite(code) {
      const invite_code = code.replace(/[^a-z0-9]/gi, '').toUpperCase();
      checkData(await client.rpc('accept_invite', { invite_code }));
    },

    async removeFriend(userId, friendId) {
      const [a, b] = [userId, friendId].sort();
      checkData(await client.from('friendships').delete().eq('person_a', a).eq('person_b', b));
    },

    async block(personId) {
      checkData(await client.rpc('block_person', { person: personId }));
    },

    async unblock(personId) {
      checkData(await client.from('blocks').delete().eq('blocked', personId));
    },

    async shareWalk(userId, id, { sport, walkedOn, distanceMeters, durationSeconds, lines }) {
      const result = await client.from('shared_walks').insert({
        id,
        owner: userId,
        sport,
        walked_on: walkedOn,
        distance_m: distanceMeters,
        duration_s: durationSeconds,
        route: lines.map((line) => line.map(({ latitude, longitude }) => [longitude, latitude])),
      });
      // The id is random, so if it exists already, the answer to an earlier try got lost.
      if (result.error?.code !== UNIQUE_VIOLATION) checkData(result);
    },

    async listSharedWalks() {
      const result = await client
        .from('shared_walks')
        .select(SUMMARY_COLUMNS)
        .order('walked_on', { ascending: false })
        .limit(50);
      checkData(result);
      return (result.data ?? []).map((row) => toSummary(row as SharedWalkRow));
    },

    async getSharedWalk(id) {
      const result = await client
        .from('shared_walks')
        .select(`${SUMMARY_COLUMNS}, route`)
        .eq('id', id)
        .maybeSingle();
      checkData(result);
      if (!result.data) return null;
      const row = result.data as SharedWalkRow & { route: [number, number][][] };
      return { ...toSummary(row), lines: row.route.map((line) => line.map(toPlace)) };
    },

    async unshareWalk(id) {
      checkData(await client.from('shared_walks').delete().eq('id', id));
    },

    async unshareAll(userId) {
      checkData(await client.from('shared_walks').delete().eq('owner', userId));
    },

    async readWeek(userId, week) {
      // Everyone has at most a few rows here, because old weeks are removed.
      const result = await client.from('weekly_distances').select('owner, week_start, distance_m');
      checkData(result);
      const rows = result.data ?? [];
      return {
        joined: rows.some((row) => row.owner === userId),
        entries: rows
          .filter((row) => row.week_start === week)
          .map((row) => ({ personId: row.owner as string, distanceMeters: row.distance_m as number }))
          .sort((a, b) => b.distanceMeters - a.distanceMeters),
      };
    },

    async saveWeek(userId, week, distanceMeters) {
      const row = { owner: userId, week_start: week, distance_m: distanceMeters };
      checkData(await client.from('weekly_distances').upsert(row));
      checkData(
        await client.from('weekly_distances').delete().eq('owner', userId).neq('week_start', week),
      );
    },

    async leaveLeaderboard(userId) {
      checkData(await client.from('weekly_distances').delete().eq('owner', userId));
    },
  };
}
