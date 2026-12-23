import type { StepSource } from './types';

/** Phones without Health Connect. The Android version is in stepSource.android.ts. */
export const stepSource: StepSource = {
  getAccess: async () => 'not-installed',
  requestAccess: async () => 'not-installed',
  read: async () => ({ count: 0, sources: [], readAt: Date.now() }),
  openSettings: () => {},
};
