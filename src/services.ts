import { openDatabaseAsync } from 'expo-sqlite';

import { expoLocationRecorder, handleRecordedPoints } from './recording/expoLocationRecorder';
import type { LocationRecorder } from './recording/types';
import { createWalkSession, type WalkSession } from './recording/walkSession';
import { stepSource } from './steps/stepSource';
import type { StepSource } from './steps/types';
import { openWalkRepository } from './storage/sqliteWalkRepository';
import type { WalkRepository } from './storage/types';

/** Everything the screens may use. This is the only file that picks implementations. */
export interface Services {
  repository: WalkRepository;
  recorder: LocationRecorder;
  session: WalkSession;
  steps: StepSource;
}

async function createServices(): Promise<Services> {
  const repository = await openWalkRepository(await openDatabaseAsync('walks.db'));
  const recorder = expoLocationRecorder;
  return {
    repository,
    recorder,
    session: createWalkSession({ repository, recorder }),
    steps: stepSource,
  };
}

let services: Promise<Services> | null = null;

export function getServices(): Promise<Services> {
  services ??= createServices().catch((error: unknown) => {
    services = null; // Allow another try.
    throw error;
  });
  return services;
}

handleRecordedPoints(async (points) => (await getServices()).session.receive(points));
