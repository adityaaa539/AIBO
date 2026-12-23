import type { StepResult, StepSource } from './types';

/** Steps since midnight. */
export async function loadTodaySteps(source: StepSource, now = Date.now()): Promise<StepResult> {
  try {
    const access = await source.getAccess();
    if (access !== 'granted') return { kind: 'no-access', access };
    const { count, sources } = await source.read(new Date(now).setHours(0, 0, 0, 0), now);
    return sources.length > 0 ? { kind: 'ready', count, sources } : { kind: 'no-data' };
  } catch (error) {
    console.warn('Steps could not be read', error);
    return { kind: 'failed' };
  }
}
