import type { Description } from '@/domain/description';
import type { HiddenPlace } from '@/domain/hideEnds';
import type { Sport } from '@/domain/sports';
import type { GeoPoint, Recording } from '@/domain/types';
import type { StepReading } from '@/steps/types';

export type WalkStatus = 'recording' | 'paused' | 'finished';

/** One activity of any sport. Named when there were only walks. */
export interface Walk extends Recording, Description {
  id: number;
  status: WalkStatus;
  startedAt: number;
  endedAt: number | null;
  steps: StepReading | null;
  /** Its id on the server, if it was ever shared. The server knows whether it still is. */
  shareId: string | null;
}

/** A finished activity as it is in a backup, without what only counts inside one phone. */
export type ActivityCopy = Omit<Walk, 'id' | 'status' | 'endedAt'> & { endedAt: number };

export interface BackupState {
  /** All finished activities. */
  total: number;
  /** Finished activities that are in no backup, or changed since. */
  missing: number;
  /** The earliest time of these. */
  since: number | null;
}

export interface WalkSummary {
  id: number;
  name: string | null;
  sport: Sport;
  startedAt: number;
  durationMs: number;
  distanceMeters: number;
}

export interface WalkRepository {
  start(at: number, sport: Sport): Promise<number>;
  pause(walkId: number, at: number): Promise<void>;
  resume(walkId: number, at: number): Promise<void>;
  finish(walkId: number, at: number): Promise<void>;
  /** Files each point under the segment that was being recorded at that moment. */
  addPoints(walkId: number, points: GeoPoint[]): Promise<void>;
  get(walkId: number): Promise<Walk | null>;
  findUnfinished(): Promise<Walk | null>;
  listFinished(): Promise<WalkSummary[]>;
  describe(walkId: number, description: Description): Promise<void>;
  saveSteps(walkId: number, steps: StepReading): Promise<void>;
  /** The id of this walk on the server. Made on first use and then kept, so there is at most one copy. */
  getShareId(walkId: number): Promise<string>;
  /** Circles around starts and ends that others must not see. They never leave the phone. */
  listHiddenPlaces(): Promise<HiddenPlace[]>;
  addHiddenPlaces(places: HiddenPlace[]): Promise<void>;
  /** Adds the activities and places that are not here yet, all or nothing. Never changes what is here. */
  restore(backup: { activities: Iterable<ActivityCopy>; hiddenPlaces: HiddenPlace[] }): Promise<{ added: number; known: number }>;
  markBackedUp(walkIds: number[]): Promise<void>;
  getBackupState(): Promise<BackupState>;
  delete(walkId: number): Promise<void>;
  /** Also forgets the hidden places. */
  deleteAll(): Promise<void>;
}

/** The part of expo-sqlite that storage needs. Tests use another SQLite with the same shape. */
export interface SqlDatabase {
  execAsync(sql: string): Promise<void>;
  runAsync(sql: string, params: SqlValue[]): Promise<{ lastInsertRowId: number; changes: number }>;
  getAllAsync<T>(sql: string, params: SqlValue[]): Promise<T[]>;
  getFirstAsync<T>(sql: string, params: SqlValue[]): Promise<T | null>;
}
export type SqlValue = string | number | null;
