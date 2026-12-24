import { openDatabaseAsync } from 'expo-sqlite';
import Storage from 'expo-sqlite/kv-store';

import nativeGoogleSignIn from '../modules/google-sign-in';

import type { GeoPoint } from './domain/types';
import { expoFileSharer } from './export/expoFileSharer';
import type { FileSharer } from './export/types';
import { expoPlaceFinder, type PlaceFinder } from './location/currentPlace';
import { expoLocationRecorder, handleRecordedPoints } from './recording/expoLocationRecorder';
import type { LocationRecorder } from './recording/types';
import { createWalkSession, type WalkSession } from './recording/walkSession';
import { createAccount, type Account } from './social/account';
import { GOOGLE_WEB_CLIENT_ID, SUPABASE_KEY, SUPABASE_URL } from './social/config';
import { createGoogleSignIn } from './social/google';
import { createSupabaseBackend } from './social/supabaseBackend';
import type { FriendsBackend, SharingBackend } from './social/types';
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
  files: FileSharer;
  account: Account;
  friends: FriendsBackend;
  sharing: SharingBackend;
}

/** With EXPO_PUBLIC_SIMULATE=1 a development build records an invented route. A release cannot do this. */
function chooseRecorder(): LocationRecorder {
  if (__DEV__ && process.env.EXPO_PUBLIC_SIMULATE === '1') {
    // Only loaded here, so that it is left out of a release.
    const { createSimulatedRecorder } =
      // eslint-disable-next-line @typescript-eslint/no-require-imports
      require('./recording/simulatedRecorder') as typeof import('./recording/simulatedRecorder');
    return createSimulatedRecorder(receive);
  }
  return expoLocationRecorder;
}

async function createServices(): Promise<Services> {
  const repository = await openWalkRepository(await openDatabaseAsync('walks.db'));
  // An exported file holds exact routes, so it does not stay longer than needed.
  expoFileSharer.clear().catch((error: unknown) => console.warn('Old exports were not deleted', error));
  const recorder = chooseRecorder();
  const session = createWalkSession({ repository, recorder });
  const social = createSupabaseBackend({ url: SUPABASE_URL, key: SUPABASE_KEY, storage: Storage });
  return {
    repository,
    recorder,
    session,
    steps: stepSource,
    stepMeter: createStepMeter({ session, sensor: pedometer }),
    placeFinder: expoPlaceFinder,
    suggester: createServerSuggester(SUGGEST_SERVER_URL),
    chosenLoop: createChosenLoop(),
    files: expoFileSharer,
    account: createAccount({
      backend: social,
      google: createGoogleSignIn(nativeGoogleSignIn, GOOGLE_WEB_CLIENT_ID),
    }),
    friends: social,
    sharing: social,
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

const receive = async (points: GeoPoint[]) => (await getServices()).session.receive(points);
handleRecordedPoints(receive);
