import type { Sport } from '@/domain/sports';
import type { LocationProblem } from '@/location/access';

/** Why recording cannot start. */
export type RecorderProblem = LocationProblem | 'failed';

/**
 * Records location while the screen is off. Points are delivered to
 * `WalkSession.receive`, sometimes late and in batches.
 */
export interface LocationRecorder {
  /** True when location may already be used, without asking. */
  isAllowed(): Promise<boolean>;
  /** False when location is switched off for the whole phone. */
  isSwitchedOn(): Promise<boolean>;
  /** Asks for permission if needed. Returns null when recording can start. */
  prepare(): Promise<RecorderProblem | null>;
  start(sport: Sport): Promise<void>;
  /** Does nothing when not recording. */
  stop(): Promise<void>;
}
