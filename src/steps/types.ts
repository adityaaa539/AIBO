/** What Health Connect said about a walk. */
export interface StepReading {
  count: number;
  /** Package names of the apps the steps came from. Empty means there is no data. */
  sources: string[];
  readAt: number;
}

export type StepAccess =
  | 'granted'
  /** Not allowed yet, or refused. */
  | 'not-granted'
  /** Health Connect is missing on this phone. */
  | 'not-installed'
  /** Health Connect is there but too old. */
  | 'update-needed';

export interface StepSource {
  getAccess(): Promise<StepAccess>;
  requestAccess(): Promise<StepAccess>;
  /** Steps between two moments, from every app that writes them. */
  read(from: number, to: number): Promise<StepReading>;
  openSettings(): void;
}

/** What to show for a walk. There is never a made-up number. */
export type StepResult =
  | { kind: 'ready'; count: number; sources: string[] }
  /** Steps may still be on their way. `count` is what has arrived so far. */
  | { kind: 'waiting'; count: number | null }
  | { kind: 'no-data' }
  | { kind: 'no-access'; access: Exclude<StepAccess, 'granted'> }
  | { kind: 'failed' };
