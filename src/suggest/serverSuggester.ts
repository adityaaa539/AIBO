import { bestLoops } from './rank';
import type { MeasuredLoop, RouteSuggester, SuggestProblem, SuggestRequest } from './types';

const TIMEOUT_MS = 45_000;

const KNOWN_PROBLEMS: SuggestProblem[] = [
  'no-street-nearby',
  'no-loops',
  'busy',
  'daily-limit',
  'unavailable',
];

type Answer = { loops: MeasuredLoop[] } | { problem: SuggestProblem };

/** About 100 m, so the exact start never leaves the phone. */
const rounded = (degrees: number) => Math.round(degrees * 1000) / 1000;

/** Loops from AIBO's own server, ranked on the phone. */
export function createServerSuggester(serverUrl: string, send: typeof fetch = fetch): RouteSuggester {
  let last: { body: string; loops: MeasuredLoop[] } | null = null;

  const ask = async (body: string): Promise<Answer> => {
    const abort = new AbortController();
    const timer = setTimeout(() => abort.abort(), TIMEOUT_MS);
    try {
      const response = await send(`${serverUrl}/api/loops`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body,
        signal: abort.signal,
      });
      const answer = (await response.json().catch(() => null)) as {
        loops?: MeasuredLoop[];
        error?: SuggestProblem;
      } | null;
      if (response.ok && Array.isArray(answer?.loops)) return { loops: answer.loops };
      if (response.status === 429) return { problem: 'busy' };
      const known = KNOWN_PROBLEMS.find((problem) => problem === answer?.error);
      return { problem: known ?? 'unavailable' };
    } catch {
      return { problem: 'offline' };
    } finally {
      clearTimeout(timer);
    }
  };

  return {
    async suggest({ start, distanceMeters, timeOfDay }: SuggestRequest) {
      const body = JSON.stringify({
        latitude: rounded(start.latitude),
        longitude: rounded(start.longitude),
        distanceMeters,
      });
      if (last?.body !== body) {
        const answer = await ask(body);
        if ('problem' in answer) return { kind: 'problem', problem: answer.problem };
        last = { body, loops: answer.loops };
      }
      return { kind: 'loops', loops: bestLoops(last.loops, timeOfDay) };
    },
  };
}
