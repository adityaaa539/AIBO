import { Pedometer } from 'expo-sensors';

import type { LiveSteps } from './liveSteps';

/**
 * The step sensor of the phone. While the app is in the background it is silent, but it
 * keeps its running total, so the next report includes the steps in between.
 */
export const pedometer: LiveSteps = {
  async requestAccess() {
    if (!(await Pedometer.isAvailableAsync())) return 'unavailable';
    const current = await Pedometer.getPermissionsAsync();
    const { granted } =
      current.status === 'undetermined' ? await Pedometer.requestPermissionsAsync() : current;
    return granted ? 'granted' : 'refused';
  },

  watch(listener) {
    const subscription = Pedometer.watchStepCount(({ steps }) => listener(steps));
    return () => subscription.remove();
  },
};
