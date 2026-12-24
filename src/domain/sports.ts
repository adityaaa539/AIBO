/** The database accepts the same list, see supabase/migrations. */
export const SPORTS = ['walk', 'run', 'ride', 'hike'] as const;
export type Sport = (typeof SPORTS)[number];

export const SPORT_NAMES: Record<Sport, string> = {
  walk: 'Walking',
  run: 'Running',
  ride: 'Cycling',
  hike: 'Hiking',
};

/** For example "Walking, Hiking". Always in the same order. */
export const listSports = (sports: readonly Sport[]) =>
  SPORTS.filter((sport) => sports.includes(sport))
    .map((sport) => SPORT_NAMES[sport])
    .join(', ');
