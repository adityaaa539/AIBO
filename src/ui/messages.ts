import { Alert, Linking } from 'react-native';

import type { RecorderProblem } from '@/recording/types';
import type { StepResult } from '@/steps/types';

const RECORDER_PROBLEMS: Record<RecorderProblem, [title: string, message: string]> = {
  denied: ['Location is not allowed', 'Allow location "While using the app" to record a walk.'],
  approximate: [
    'Precise location is off',
    'With approximate location the route and distance would be wrong. Turn on "Use precise location".',
  ],
  'switched-off': ['Location is switched off', 'Switch on location on your phone and try again.'],
  failed: ['Recording did not start', 'Please try again. Restart the app if this happens again.'],
};

export function showRecorderProblem(problem: RecorderProblem) {
  const [title, message] = RECORDER_PROBLEMS[problem];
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
        note: 'Waiting for step data. Phones send steps a few minutes late. Open this walk again later.',
      };
    case 'no-data':
      return {
        value: '–',
        note: 'No step data. No app on this phone recorded steps in Health Connect during this walk.',
      };
    case 'failed':
      return { value: '–', note: 'Steps could not be read. Open this walk again to retry.' };
    case 'no-access':
      return { value: '–', note: STEP_ACCESS_NOTES[result.access] };
  }
}

export const STEP_ACCESS_NOTES = {
  'not-granted': 'Steps are off. Connect Health Connect in Settings to see them.',
  'not-installed': 'Health Connect is not available on this phone, so steps cannot be shown.',
  'update-needed': 'Health Connect must be installed or updated from the Play Store to show steps.',
};
