import {
  aggregateRecord,
  getGrantedPermissions,
  getSdkStatus,
  initialize,
  openHealthConnectSettings,
  requestPermission,
  SdkAvailabilityStatus,
} from 'react-native-health-connect';

import type { StepAccess, StepSource } from './types';

const READ_STEPS = { accessType: 'read', recordType: 'Steps' } as const;

const includesSteps = (permissions: { accessType: string; recordType: string }[]) =>
  permissions.some((p) => p.accessType === 'read' && p.recordType === 'Steps');

async function connect(): Promise<StepAccess | null> {
  const status = await getSdkStatus();
  if (status === SdkAvailabilityStatus.SDK_UNAVAILABLE) return 'not-installed';
  if (status !== SdkAvailabilityStatus.SDK_AVAILABLE) return 'update-needed';
  await initialize();
  return null;
}

/** Steps from Health Connect. No origin filter is set, so Android's own counter is included. */
export const stepSource: StepSource = {
  async getAccess() {
    const problem = await connect();
    if (problem) return problem;
    return includesSteps(await getGrantedPermissions()) ? 'granted' : 'not-granted';
  },

  async requestAccess() {
    const problem = await connect();
    if (problem) return problem;
    return includesSteps(await requestPermission([READ_STEPS])) ? 'granted' : 'not-granted';
  },

  async read(from, to) {
    const result = await aggregateRecord({
      recordType: 'Steps',
      timeRangeFilter: {
        operator: 'between',
        startTime: new Date(from).toISOString(),
        // Health Connect refuses an empty time range.
        endTime: new Date(Math.max(to, from + 1000)).toISOString(),
      },
    });
    return { count: result.COUNT_TOTAL, sources: result.dataOrigins, readAt: Date.now() };
  },

  openSettings: openHealthConnectSettings,
};
