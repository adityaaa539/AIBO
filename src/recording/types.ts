import type { GeoPoint } from '@/domain/types';

/** Why recording cannot start. */
export type RecorderProblem = 'denied' | 'approximate' | 'switched-off' | 'failed';

/**
 * Records location while the screen is off. Points are delivered to
 * `WalkSession.receive`, sometimes late and in batches.
 */
export interface LocationRecorder {
  /** True when location may already be used, without asking. */
  isAllowed(): Promise<boolean>;
  /** Asks for permission if needed. Returns null when recording can start. */
  prepare(): Promise<RecorderProblem | null>;
  start(): Promise<void>;
  /** Does nothing when not recording. */
  stop(): Promise<void>;
}
