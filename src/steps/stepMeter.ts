import { isOnFoot } from '@/domain/sports';
import type { WalkSession } from '@/recording/walkSession';

import type { LiveSteps } from './liveSteps';

export type StepMeterState =
  /** No activity on foot, or the sensor has not been asked yet. */
  | { kind: 'off' }
  /** Steps since the walk began, pauses included, like the final number. */
  | { kind: 'counting'; count: number }
  /** The app was closed during this walk, so a live number would be too low. */
  | { kind: 'lost' }
  | { kind: 'refused' }
  | { kind: 'unavailable' };

export interface StepMeter {
  getState(): StepMeterState;
  subscribe(listener: () => void): () => void;
}

interface Dependencies {
  session: Pick<WalkSession, 'getState' | 'subscribe'>;
  sensor: LiveSteps;
}

/** Counts steps live during a walk. Nothing here is saved: the final number comes from Health Connect. */
export function createStepMeter({ session, sensor }: Dependencies): StepMeter {
  let state: StepMeterState = { kind: 'off' };
  let walkId: number | null = null;
  let previousPhase = session.getState().phase;
  let stopWatching = () => {};
  const listeners = new Set<() => void>();

  const setState = (next: StepMeterState) => {
    state = next;
    listeners.forEach((listener) => listener());
  };

  const count = async (id: number) => {
    const access = await sensor.requestAccess().catch((error: unknown) => {
      console.warn('The step sensor failed', error);
      return 'unavailable' as const;
    });
    if (walkId !== id) return; // The walk ended while the question was open.
    if (access !== 'granted') return setState({ kind: access });
    let first: number | null = null;
    setState({ kind: 'counting', count: 0 });
    stopWatching = sensor.watch((reading) => {
      first ??= reading;
      setState({ kind: 'counting', count: Math.max(0, reading - first) });
    });
  };

  session.subscribe(() => {
    const { phase, walk } = session.getState();
    const isNewWalk = previousPhase === 'idle' && phase === 'recording';
    previousPhase = phase;
    const id = walk?.id ?? null;
    if (id === walkId) return;
    walkId = id;
    stopWatching();
    stopWatching = () => {};
    if (!walk || !isOnFoot(walk.sport)) setState({ kind: 'off' });
    else if (isNewWalk) void count(walk.id);
    else setState({ kind: 'lost' });
  });

  return {
    getState: () => state,
    subscribe: (listener) => {
      listeners.add(listener);
      return () => void listeners.delete(listener);
    },
  };
}
