import { openDatabaseAsync } from 'expo-sqlite';

import { expoPlaceFinder, type PlaceFinder } from './location/currentPlace';
import { expoLocationRecorder, handleRecordedPoints } from './recording/expoLocationRecorder';
import type { LocationRecorder } from './recording/types';
import { createWalkSession, type WalkSession } from './recording/walkSession';
import { pedometer } from './steps/pedometer';
import { createStepMeter, type StepMeter } from './steps/stepMeter';
import { stepSource } from './steps/stepSource';
import type { StepSource } from './steps/types';
import { openWalkRepository } from './storage/sqliteWalkRepository';
import type { WalkRepository } from './storage/types';
import { createChosenLoop, type ChosenLoop } from './suggest/chosenLoop';
import { SUGGEST_SERVER_URL } from './suggest/config';
import { createServerSuggester } from './suggest/serverSuggester';
import type { RouteSuggester } from './suggest/types';

/** Everything the screens may use. This is the only file that picks implementations. */
export interface Services {
  repository: WalkRepository;
  recorder: LocationRecorder;
  session: WalkSession;
  steps: StepSource;
  stepMeter: StepMeter;
  placeFinder: PlaceFinder;
  suggester: RouteSuggester;
  chosenLoop: ChosenLoop;
}

async function createServices(): Promise<Services> {
  const repository = await openWalkRepository(await openDatabaseAsync('walks.db'));
  const recorder = expoLocationRecorder;
  const session = createWalkSession({ repository, recorder });
  return {
    repository,
    recorder,
    session,
    steps: stepSource,
    stepMeter: createStepMeter({ session, sensor: pedometer }),
    placeFinder: expoPlaceFinder,
    suggester: createServerSuggester(SUGGEST_SERVER_URL),
    chosenLoop: createChosenLoop(),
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
