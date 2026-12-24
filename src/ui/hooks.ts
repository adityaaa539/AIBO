import { useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { AppState } from 'react-native';

import { gpsStatus, type GpsStatus } from '@/domain/gps';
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

const SWITCH_CHECK_MS = 5000;

/** Null while nothing is being recorded. */
export function useGps(): GpsStatus | null {
  const { recorder } = useServices();
  const { phase, walk, heardAt } = useSession();
  const recording = phase === 'recording';
  const now = useNow(recording);
  // With the screen off, readings come once a minute. Silence only counts from when it was switched on.
  const [shownAt, setShownAt] = useState(Date.now);
  useOnShow(async () => setShownAt(Date.now()));

  const [isSwitchedOff, setSwitchedOff] = useState(false);
  useEffect(() => {
    if (!recording) return;
    const check = () => {
      recorder.isSwitchedOn().then(
        (on) => setSwitchedOff(!on),
        (error: unknown) => console.warn('Location could not be checked', error),
      );
    };
    check();
    const timer = setInterval(check, SWITCH_CHECK_MS);
    return () => clearInterval(timer);
  }, [recording, recorder]);

  if (!recording) return null;
  const accuracy = walk?.segments.at(-1)?.points.at(-1)?.accuracy;
  return gpsStatus({ accuracy, quietMs: now - Math.max(shownAt, heardAt ?? 0), isSwitchedOff });
}

/** Like useOnShow, for loading what the screen shows. Says when that failed and can try again. */
export function useLoadOnShow(load: () => Promise<void>) {
  const [failed, setFailed] = useState(false);
  const run = async () => {
    try {
      await load();
      setFailed(false);
    } catch (error) {
      console.warn('Loading failed', error);
      setFailed(true);
    }
  };
  useOnShow(run);
  return { failed, retry: () => void run() };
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
