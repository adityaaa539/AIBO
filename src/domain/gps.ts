import { GPS_QUIET_MS, TRACK_RULES } from './config';

export type GpsStatus = 'good' | 'weak' | 'searching' | 'switched-off';

interface Signals {
  /** Of the latest reading in metres. Null when the phone did not say, undefined before the first one. */
  accuracy: number | null | undefined;
  /** How long nothing has arrived. */
  quietMs: number;
  isSwitchedOff: boolean;
}

export function gpsStatus({ accuracy, quietMs, isSwitchedOff }: Signals): GpsStatus {
  if (isSwitchedOff) return 'switched-off';
  if (accuracy === undefined || quietMs > GPS_QUIET_MS) return 'searching';
  return accuracy === null || accuracy > TRACK_RULES.maxAccuracyMeters ? 'weak' : 'good';
}
