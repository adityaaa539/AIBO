import type { StepReading, StepResult, StepSource } from './types';

/** Phones write steps in batches, so a number read sooner may be incomplete. */
const SETTLED_AFTER_MS = 5 * 60_000;
/** Watches and other apps may deliver steps hours later. */
const FINAL_AFTER_MS = 24 * 60 * 60_000;

interface FinishedWalk {
  id: number;
  startedAt: number;
  endedAt: number;
  steps: StepReading | null;
}

interface Dependencies {
  source: StepSource;
  save: (walkId: number, reading: StepReading) => Promise<void>;
  now?: () => number;
}

const ready = ({ count, sources }: StepReading): StepResult => ({ kind: 'ready', count, sources });

export async function loadWalkSteps(
  walk: FinishedWalk,
  { source, save, now = Date.now }: Dependencies,
): Promise<StepResult> {
  const sinceEnd = now() - walk.endedAt;
  if (walk.steps && sinceEnd > FINAL_AFTER_MS) return ready(walk.steps);

  try {
    const access = await source.getAccess();
    if (access !== 'granted') {
      return walk.steps ? ready(walk.steps) : { kind: 'no-access', access };
    }
    const reading = await source.read(walk.startedAt, walk.endedAt);
    const hasData = reading.sources.length > 0;
    if (sinceEnd < SETTLED_AFTER_MS) {
      return { kind: 'waiting', count: hasData ? reading.count : null };
    }
    if (!hasData) return walk.steps ? ready(walk.steps) : { kind: 'no-data' };
    await save(walk.id, reading);
    return ready(reading);
  } catch (error) {
    console.warn('Steps could not be read', error);
    return walk.steps ? ready(walk.steps) : { kind: 'failed' };
  }
}
