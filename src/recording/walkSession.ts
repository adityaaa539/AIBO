import type { Sport } from '@/domain/sports';
import type { GeoPoint } from '@/domain/types';
import type { Walk, WalkRepository } from '@/storage/types';

import type { LocationRecorder, RecorderProblem } from './types';

/** Readings may be delivered a minute or two late, so a shorter silence is normal. */
const INTERRUPTED_AFTER_MS = 3 * 60_000;

export type SessionPhase =
  | 'loading'
  | 'idle'
  | 'recording'
  | 'paused'
  /** The app was closed while recording and a stretch is missing. The user decides. */
  | 'interrupted';

export interface SessionState {
  phase: SessionPhase;
  walk: Walk | null;
}

export interface WalkSession {
  getState(): SessionState;
  subscribe(listener: () => void): () => void;
  /** Call when the app comes on screen. Picks up an unfinished walk. */
  open(): Promise<void>;
  start(sport: Sport): Promise<RecorderProblem | null>;
  pause(): Promise<void>;
  resume(): Promise<RecorderProblem | null>;
  /** Returns the id of the saved walk. */
  finish(): Promise<number | null>;
  discard(): Promise<void>;
  /** Called with new points, also while no screen is open. */
  receive(points: GeoPoint[]): Promise<void>;
}

interface Dependencies {
  repository: WalkRepository;
  recorder: LocationRecorder;
  now?: () => number;
}

const lastKnownTime = (walk: Walk) => {
  const segment = walk.segments[walk.segments.length - 1];
  return segment.points[segment.points.length - 1]?.time ?? segment.startedAt;
};

export function createWalkSession({
  repository,
  recorder,
  now = Date.now,
}: Dependencies): WalkSession {
  let state: SessionState = { phase: 'loading', walk: null };
  const listeners = new Set<() => void>();
  /** True until a walk found in storage has been looked at with a screen open. */
  let needsReview = false;
  let returnedAt = Infinity;
  let lastFinishedId: number | null = null;

  const setState = (next: SessionState) => {
    state = next;
    listeners.forEach((listener) => listener());
  };
  const show = async (phase: SessionPhase, walkId: number) =>
    setState({ phase, walk: await repository.get(walkId) });

  // One thing at a time, so a double tap or a late point cannot interfere.
  let last: Promise<unknown> = Promise.resolve();
  const inTurn = <T>(work: () => Promise<T>): Promise<T> => {
    const result = last.then(work);
    last = result.catch(() => undefined);
    return result;
  };

  const load = async () => {
    if (state.phase !== 'loading') return;
    const walk = await repository.findUnfinished();
    if (!walk) return setState({ phase: 'idle', walk: null });
    needsReview = walk.status === 'recording';
    setState({ phase: needsReview ? 'recording' : 'paused', walk });
  };

  const tryRecording = async (sport: Sport): Promise<RecorderProblem | null> => {
    try {
      const problem = await recorder.prepare();
      if (problem) return problem;
      await recorder.start(sport);
      return null;
    } catch (error) {
      console.warn('Recording could not start', error);
      return 'failed';
    }
  };

  return {
    getState: () => state,
    subscribe: (listener) => {
      listeners.add(listener);
      return () => void listeners.delete(listener);
    },

    open: () =>
      inTurn(async () => {
        await load();
        const { walk } = state;
        if (!needsReview || !walk) return;
        needsReview = false;
        const missing = now() - lastKnownTime(walk);
        if (missing <= INTERRUPTED_AFTER_MS && (await tryRecording(walk.sport)) === null) return;
        returnedAt = now();
        setState({ phase: 'interrupted', walk });
      }),

    start: (sport) =>
      inTurn(async () => {
        await load();
        if (state.phase !== 'idle') return null;
        // Ask first, so that time spent in permission dialogs is not part of the walk.
        const problem = await recorder.prepare();
        if (problem) return problem;
        const id = await repository.start(now(), sport);
        const failure = await tryRecording(sport);
        if (failure) {
          await repository.delete(id);
          return failure;
        }
        await show('recording', id);
        return null;
      }),

    pause: () =>
      inTurn(async () => {
        if (state.phase !== 'recording' || !state.walk) return;
        const { id } = state.walk;
        await repository.pause(id, now());
        await recorder.stop();
        await show('paused', id);
      }),

    resume: () =>
      inTurn(async () => {
        const { phase, walk } = state;
        if ((phase !== 'paused' && phase !== 'interrupted') || !walk) return null;
        const problem = await tryRecording(walk.sport);
        if (problem) return problem;
        if (phase === 'interrupted') await repository.pause(walk.id, lastKnownTime(walk));
        await repository.resume(walk.id, now());
        returnedAt = Infinity;
        await show('recording', walk.id);
        return null;
      }),

    finish: () =>
      inTurn(async () => {
        const { phase, walk } = state;
        if (!walk) return null;
        await repository.finish(walk.id, phase === 'interrupted' ? lastKnownTime(walk) : now());
        await recorder.stop();
        returnedAt = Infinity;
        lastFinishedId = walk.id;
        setState({ phase: 'idle', walk: null });
        return walk.id;
      }),

    discard: () =>
      inTurn(async () => {
        const { walk } = state;
        if (!walk) return;
        await recorder.stop();
        await repository.delete(walk.id);
        returnedAt = Infinity;
        setState({ phase: 'idle', walk: null });
      }),

    receive: (points) =>
      inTurn(async () => {
        await load();
        const { phase, walk } = state;
        const id = walk?.id ?? lastFinishedId;
        if (id === null) return;
        await repository.addPoints(id, points.filter((point) => point.time < returnedAt));
        if (walk) await show(phase, id);
      }),
  };
}
