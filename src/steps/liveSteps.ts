export type LiveStepsAccess = 'granted' | 'refused' | 'unavailable';

/** The phone's own step sensor. An estimate, but it answers at once. */
export interface LiveSteps {
  /** Asks the first time only. */
  requestAccess(): Promise<LiveStepsAccess>;
  /** Reports a number that only goes up. Only the difference between two reports means something. */
  watch(listener: (reading: number) => void): () => void;
}
