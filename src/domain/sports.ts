/** Also the words for one activity: a walk, a run, a ride, a hike. The database accepts the same list. */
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

/** Only then do steps count, and is pace more useful than speed. */
export const isOnFoot = (sport: Sport) => sport !== 'ride';
