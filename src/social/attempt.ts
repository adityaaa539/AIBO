import { SocialError, type SocialProblem } from './types';

export function problemOf(error: unknown): SocialProblem {
  console.warn('Social request failed', error);
  return error instanceof SocialError ? error.problem : 'failed';
}

/** Runs an action and answers with the problem to show, or null when it worked. */
export async function attempt(action: () => Promise<void>): Promise<SocialProblem | null> {
  try {
    await action();
    return null;
  } catch (error) {
    return problemOf(error);
  }
}
