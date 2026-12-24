import type { SharedRoute } from '@/domain/share';
import type { Sport } from '@/domain/sports';

export type SocialProblem = 'offline' | 'failed' | 'invite-not-valid' | 'username-taken' | 'sharing-full';

/** Thrown by a SocialBackend. */
export class SocialError extends Error {
  constructor(
    readonly problem: SocialProblem,
    cause?: unknown,
  ) {
    super(`Social request: ${problem}`, { cause });
  }
}

export type GoogleProblem = 'no-google' | 'no-account' | 'failed';

export type GoogleResult =
  | { kind: 'token'; idToken: string; nonce: string }
  | { kind: 'cancelled' }
  | { kind: 'problem'; problem: GoogleProblem };

export interface GoogleSignIn {
  signIn(): Promise<GoogleResult>;
  signOut(): Promise<void>;
}

/** What friends see of a person. */
export interface Profile {
  name: string;
  /** Unique, without the @. */
  username: string | null;
  sports: Sport[];
}

/** The server side of accounts. Each function throws a SocialError when it does not work. */
export interface SocialBackend {
  /** The signed-in person, or null. */
  getUserId(): Promise<string | null>;
  signIn(idToken: string, nonce: string): Promise<void>;
  signOut(): Promise<void>;
  /** Null until a name is chosen. */
  getProfile(userId: string): Promise<Profile | null>;
  /** Creates the profile, or changes only the given parts. */
  saveProfile(userId: string, changes: ProfileChanges): Promise<void>;
  deleteAccount(): Promise<void>;
}

export type ProfileChanges = Pick<Profile, 'name'> & Partial<Profile>;

export interface Person extends Profile {
  id: string;
}

/** Each function throws a SocialError when it does not work. */
export interface FriendsBackend {
  /** Friends and the people I blocked, by name. */
  listPeople(userId: string): Promise<{ friends: Person[]; blocked: Person[] }>;
  /** A code that works once, for a week. It replaces my last one. */
  createInvite(): Promise<string>;
  acceptInvite(code: string): Promise<void>;
  removeFriend(userId: string, friendId: string): Promise<void>;
  /** Also ends the friendship. */
  block(personId: string): Promise<void>;
  unblock(personId: string): Promise<void>;
}

export interface SharedWalkSummary extends Omit<SharedRoute, 'lines'> {
  id: string;
  ownerId: string;
}
export type SharedWalk = SharedWalkSummary & SharedRoute;

/** Each function throws a SocialError when it does not work. */
export interface SharingBackend {
  shareWalk(userId: string, id: string, route: SharedRoute): Promise<void>;
  /** The latest activities of friends and me. */
  listSharedWalks(): Promise<SharedWalkSummary[]>;
  /** Null when it is no longer shared. */
  getSharedWalk(id: string): Promise<SharedWalk | null>;
  unshareWalk(id: string): Promise<void>;
  unshareAll(userId: string): Promise<void>;

  /** `week` is the date of its Monday. Entries are sorted, the longest distance first. */
  readWeek(userId: string, week: string): Promise<{ joined: boolean; entries: WeekEntry[] }>;
  /** Joins the leaderboard, or updates my distance. */
  saveWeek(userId: string, week: string, distanceMeters: number): Promise<void>;
  leaveLeaderboard(userId: string): Promise<void>;
}

export interface WeekEntry {
  personId: string;
  distanceMeters: number;
}
