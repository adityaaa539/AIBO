export const ORS_URL =
  'https://api.heigit.org/openrouteservice/v2/directions/foot-walking/geojson';
export const OHSOME_URL = 'https://api.heigit.org/ohsome-api/v2/extraction/features.parquet';

export const MIN_DISTANCE = 1000;
export const MAX_DISTANCE = 10_000;

export const LOOPS = {
  seeds: [1, 2, 3, 4, 5, 6],
  points: 3,
  /** Loops come back longer than asked, so ask for a little less. */
  askFor: 0.9,
  shortest: 0.75,
  longest: 1.3,
  /** Two loops sharing more than this are the same loop to a walker. */
  sameLoop: 0.6,
};

/** Distances in metres. */
export const MEASURE = {
  sampleEvery: 10,
  streetWithin: 15,
  mainRoadWithin: 20,
  greenWithin: 25,
};

export const TIMEOUT_MS = { loops: 15_000, map: 20_000 };
