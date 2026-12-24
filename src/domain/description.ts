import { nameByTime } from './calendar';
import type { Sport } from './sports';

/** What a person wrote about an activity. It stays on the phone. */
export interface Description {
  name: string | null;
  notes: string | null;
}

export const NAME_LIMIT = 60;
export const NOTES_LIMIT = 1000;

/** By characters as people count them, so that no emoji is cut in half. */
const cut = (text: string, limit: number) => [...text].slice(0, limit).join('').trimEnd();

export const tidyDescription = (name: string, notes: string): Description => ({
  name: cut(name.trim().replace(/\s+/g, ' '), NAME_LIMIT) || null,
  notes: cut(notes.trim(), NOTES_LIMIT) || null,
});

/** The name for your own eyes. Without one it says the time of day, which others must not learn. */
export const titleOf = ({ name, startedAt, sport }: { name: string | null; startedAt: number; sport: Sport }) =>
  name ?? nameByTime(startedAt, sport);
