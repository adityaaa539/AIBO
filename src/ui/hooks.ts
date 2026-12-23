import { useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { AppState } from 'react-native';

import type { SessionState } from '@/recording/walkSession';

import { useServices } from './ServicesProvider';

export function useSession(): SessionState {
  const { session } = useServices();
  return useSyncExternalStore(session.subscribe, session.getState);
}

export function useChosenLoop() {
  const { chosenLoop } = useServices();
  return useSyncExternalStore(chosenLoop.subscribe, chosenLoop.get);
}

export function useAccount() {
  const { account } = useServices();
  return useSyncExternalStore(account.subscribe, account.getState);
}

export function useStepMeter() {
  const { stepMeter } = useServices();
  return useSyncExternalStore(stepMeter.subscribe, stepMeter.getState);
}

/** The current time, updated every second while `ticking`. */
export function useNow(ticking: boolean): number {
  const [now, setNow] = useState(Date.now);
  useEffect(() => {
    if (!ticking) return;
    const tick = () => setNow(Date.now());
    const first = setTimeout(tick, 0);
    const timer = setInterval(tick, 1000);
    return () => {
      clearTimeout(first);
      clearInterval(timer);
    };
  }, [ticking]);
  return now;
}

/** Runs when the screen is shown and when the app returns to it, e.g. from Settings. */
export function useOnShow(action: () => Promise<void>) {
  const latest = useRef(action);
  useEffect(() => {
    latest.current = action;
  });
  useFocusEffect(
    useCallback(() => {
      const run = () => {
        latest.current().catch((error: unknown) => console.warn('Refresh failed', error));
      };
      run();
      const subscription = AppState.addEventListener('change', (state) => {
        if (state === 'active') run();
      });
      return () => subscription.remove();
    }, []),
  );
}
