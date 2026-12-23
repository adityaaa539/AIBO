import type { Place } from '@/domain/types';

export type TimeOfDay = 'morning' | 'evening';

export interface SuggestRequest {
  start: Place;
  distanceMeters: number;
  timeOfDay: TimeOfDay;
}

export interface Suggestion {
  line: Place[];
  distanceMeters: number;
  /** Short facts from the map. Missing facts are named as unknown. */
  reasons: string[];
}

export type SuggestProblem =
  | 'offline'
  | 'no-street-nearby'
  | 'no-loops'
  | 'busy'
  | 'daily-limit'
  | 'unavailable';

export type SuggestResult =
  | { kind: 'loops'; loops: Suggestion[] }
  | { kind: 'problem'; problem: SuggestProblem };

/** Suggests up to three loops, best first. */
export interface RouteSuggester {
  suggest(request: SuggestRequest): Promise<SuggestResult>;
}

/** What the server says about a loop. Shares go from 0 to 1. Null means the map data was missing. */
export interface MeasuredLoop {
  line: [longitude: number, latitude: number][];
  distanceMeters: number;
  surroundings: Surroundings | null;
}

export interface Surroundings {
  green: number;
  mainRoad: number;
  lit: number;
  unlit: number;
  lightingUnknown: number;
  greenNotLit: number;
}
