export type SocialProblem = 'offline' | 'failed';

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

/** The server side of accounts. Each function throws a SocialError when it does not work. */
export interface SocialBackend {
  /** The signed-in person, or null. */
  getUserId(): Promise<string | null>;
  signIn(idToken: string, nonce: string): Promise<void>;
  signOut(): Promise<void>;
  getName(userId: string): Promise<string | null>;
  saveName(userId: string, name: string): Promise<void>;
  deleteAccount(): Promise<void>;
}
