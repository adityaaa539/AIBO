import { Alert, Linking } from 'react-native';

import type { GpsStatus } from '@/domain/gps';
import type { CurrentPlace } from '@/location/currentPlace';
import type { RecorderProblem } from '@/recording/types';
import type { AccountProblem } from '@/social/account';
import type { StepMeterState } from '@/steps/stepMeter';
import type { StepResult } from '@/steps/types';
import type { SuggestProblem } from '@/suggest/types';

type LocationTrouble = RecorderProblem | Extract<CurrentPlace, { problem: string }>['problem'];

const LOCATION_PROBLEMS: Record<LocationTrouble, [title: string, message: string]> = {
  denied: ['Location is not allowed', 'Allow location "While using the app" to record activities and find loops.'],
  approximate: [
    'Precise location is off',
    'With approximate location the route and distance would be wrong. Turn on "Use precise location".',
  ],
  'switched-off': ['Location is switched off', 'Switch on location on your phone and try again.'],
  'not-found': ['Your place was not found', 'Go outside or near a window and try again.'],
  failed: ['Recording did not start', 'Please try again. Restart the app if this happens again.'],
};

export function showLocationProblem(problem: LocationTrouble) {
  const [title, message] = LOCATION_PROBLEMS[problem];
  const canFixInSettings = problem === 'denied' || problem === 'approximate';
  Alert.alert(title, message, [
    { text: 'OK' },
    ...(canFixInSettings
      ? [{ text: 'Open settings', onPress: () => void Linking.openSettings() }]
      : []),
  ]);
}

export function confirmDelete(title: string, message: string, onConfirm: () => Promise<void>) {
  Alert.alert(title, message, [
    { text: 'Cancel', style: 'cancel' },
    {
      text: 'Delete',
      style: 'destructive',
      onPress: () => {
        onConfirm().catch(() => Alert.alert('Not deleted', 'Something went wrong. Please try again.'));
      },
    },
  ]);
}

/** Says what is in the file before it is made. `run` returns how many activities were exported. */
export function confirmExport(what: string, run: () => Promise<number>) {
  Alert.alert(
    `Export ${what}?`,
    'The GPX file contains the exact route with start and end, the times, and your names and notes. Whoever gets it can see where you live, if you started there. You choose where it goes next.',
    [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Export',
        onPress: () => {
          run().then(
            (count) => count === 0 && Alert.alert('Nothing to export', 'Record an activity first.'),
            (error: unknown) => {
              console.warn('Export failed', error);
              Alert.alert('Not exported', 'Check that your phone has free storage, and try again.');
            },
          );
        },
      },
    ],
  );
}

export const ACCOUNT_PROBLEMS: Record<AccountProblem, string> = {
  offline: 'No answer. Check your internet connection and try again.',
  failed: 'That did not work. Please try again later.',
  'invite-not-valid': 'This code does not work. It may be mistyped, used, expired or your own. Ask for a new one.',
  'username-taken': 'This username is taken. Try another one.',
  'sharing-full': 'There is no more room for shared activities. Stop sharing an older one first.',
  'no-google': 'Google sign-in is not available on this phone. It needs Google Play services.',
  'no-account': 'There is no Google account on this phone. Add one in the phone settings first.',
};

export const GPS_NOTES: Record<GpsStatus, { title: string; note?: string }> = {
  good: { title: 'GPS good' },
  weak: {
    title: 'GPS weak',
    note: 'Your position is too uncertain, so it does not count. Move away from walls and tall buildings.',
  },
  searching: {
    title: 'Searching for GPS',
    note: 'Without a signal, no route and distance are added. Go outside, under open sky.',
  },
  'switched-off': {
    title: 'Location is switched off',
    note: 'Your route is not being recorded. Switch on location on your phone.',
  },
};

export const SUGGEST_PROBLEMS: Record<SuggestProblem, string> = {
  offline: 'No answer. Check your internet connection and try again.',
  'no-street-nearby': 'No street or path was found near you.',
  'no-loops': 'No good loop was found here. Try another distance.',
  busy: 'Too many searches right now. Try again in a minute.',
  'daily-limit': 'All searches for today are used up. Try again tomorrow.',
  unavailable: 'Suggestions are not available right now. Try again later.',
};

/** The number to show, and a sentence that says how far it can be trusted. */
export function describeSteps(result: StepResult): { value: string; note: string } {
  switch (result.kind) {
    case 'ready':
      return {
        value: String(result.count),
        note: `Steps from Health Connect. Source: ${result.sources.join(', ')}`,
      };
    case 'waiting':
      return {
        value: result.count === null ? '–' : `${result.count}…`,
        note: 'Waiting for step data. Phones send steps a few minutes late. Open this activity again later.',
      };
    case 'no-data':
      return {
        value: '–',
        note: 'No step data. No app on this phone recorded steps in Health Connect during this activity.',
      };
    case 'failed':
      return { value: '–', note: 'Steps could not be read. Open this activity again to retry.' };
    case 'no-access':
      return { value: '–', note: STEP_ACCESS_NOTES[result.access] };
  }
}

interface MeterReading {
  count: number | null;
  note?: string;
}

export function describeTodaySteps(result: StepResult | null): MeterReading {
  switch (result?.kind) {
    case undefined:
      return { count: null };
    case 'ready':
      return { count: result.count, note: 'From Health Connect. Can be a few minutes behind.' };
    case 'waiting':
    case 'no-data':
      return { count: null, note: 'Health Connect has no steps for today yet.' };
    case 'failed':
      return { count: null, note: 'Steps could not be read.' };
    case 'no-access':
      return { count: null, note: STEP_ACCESS_NOTES[result.access] };
  }
}

export function describeLiveSteps(state: StepMeterState): MeterReading {
  const later = 'Steps appear afterwards.';
  switch (state.kind) {
    case 'off':
      return { count: null };
    case 'counting':
      return { count: state.count, note: 'Live estimate from your phone’s step sensor.' };
    case 'lost':
      return { count: null, note: `The app was closed, so the live count is incomplete. ${later}` };
    case 'refused':
      return { count: null, note: `To count live, allow “Physical activity” in the app settings. ${later}` };
    case 'unavailable':
      return { count: null, note: `This phone has no live step count. ${later}` };
  }
}

export const STEP_ACCESS_NOTES = {
  'not-granted': 'Steps are off. Connect Health Connect in Settings, on the You tab, to see them.',
  'not-installed': 'Health Connect is not available on this phone, so steps cannot be shown.',
  'update-needed': 'Health Connect must be installed or updated from the Play Store to show steps.',
};
