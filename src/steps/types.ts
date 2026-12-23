/** What Health Connect said about a walk. */
export interface StepReading {
  count: number;
  /** Package names of the apps the steps came from. Empty means there is no data. */
  sources: string[];
  readAt: number;
}
