import { parquetReadObjects } from 'hyparquet';
import { compressors } from 'hyparquet-compressors';

import { LOOPS, OHSOME_URL, ORS_URL, TIMEOUT_MS } from './config.js';
import { lengthOf, withoutDeadEnds } from './trim.js';
import { ServiceError, type AreaMap, type Lighting, type LngLat } from './types.js';

interface Access {
  key: string;
  fetch?: typeof fetch;
}
export interface LoopRequest {
  start: LngLat;
  meters: number;
  seed: number;
}

const DAY_MS = 24 * 60 * 60_000;
const MAP_MARGIN_METERS = 50;

const post = (url: string, body: unknown, { key, fetch: send = fetch }: Access, timeout: number) =>
  send(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: key },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(timeout),
  });

export async function fetchLoop({ start, meters, seed }: LoopRequest, access: Access) {
  const response = await post(
    ORS_URL,
    {
      coordinates: [start],
      instructions: false,
      options: { round_trip: { length: meters, points: LOOPS.points, seed } },
    },
    access,
    TIMEOUT_MS.loops,
  );
  const answer = await response.json().catch(() => null);
  if (response.status === 404 && answer?.error?.code === 2010) {
    throw new ServiceError('no-street-nearby');
  }
  if (response.status === 429) throw new ServiceError('busy');
  // A wrong key gives 403 too, so look at what is left of the day's limit.
  if (response.status === 403 && response.headers.get('x-ratelimit-remaining') === '0') {
    throw new ServiceError('daily-limit');
  }
  const route = response.ok ? answer?.features?.[0] : null;
  if (!route) throw new ServiceError('unavailable');
  const line = withoutDeadEnds(route.geometry.coordinates);
  return { line, distanceMeters: lengthOf(line) };
}

const MAIN_ROADS = /^(motorway|trunk|primary|secondary)(_link)?$/;

const FILTER = [
  '(geometry:line and highway=* and highway!=proposed and highway!=construction)',
  `(geometry:polygon and (${[
    'leisure in (park,nature_reserve,common)',
    '(leisure=garden and name=*)',
    'landuse in (forest,meadow,recreation_ground,village_green)',
    'natural in (wood,scrub,grassland,heath,beach,water)',
  ].join(' or ')}))`,
].join(' or ');

function lightingOf(tag: string | undefined): Lighting {
  if (!tag) return 'unknown';
  return tag === 'no' || tag === 'disused' ? 'unlit' : 'lit';
}

/** Streets and green areas around the given loops. */
export async function fetchAreaMap(
  lines: LngLat[][],
  { now = Date.now(), ...access }: Access & { now?: number },
): Promise<AreaMap> {
  const response = await post(
    OHSOME_URL,
    {
      aoi: boxAround(lines),
      filter: FILTER,
      // The newest data may not be there yet.
      time: new Date(now - 2 * DAY_MS).toISOString().slice(0, 10),
    },
    access,
    TIMEOUT_MS.map,
  );
  if (!response.ok) throw new Error(`Map data: status ${response.status}`);
  // Only these two columns are read. The others name the people who edited the map.
  const rows = (await parquetReadObjects({
    file: await response.arrayBuffer(),
    compressors,
    columns: ['tags', 'geom'],
  })) as { tags: Record<string, string>; geom: GeoJSON.Geometry }[];

  const map: AreaMap = { streets: [], green: [] };
  for (const { tags, geom } of rows) {
    if (geom.type === 'Polygon') map.green.push(geom.coordinates as LngLat[][]);
    if (geom.type === 'MultiPolygon') map.green.push(...(geom.coordinates as LngLat[][][]));
    if (!tags.highway) continue;
    const street = { main: MAIN_ROADS.test(tags.highway), lighting: lightingOf(tags.lit) };
    if (geom.type === 'LineString') map.streets.push({ line: geom.coordinates as LngLat[], ...street });
    if (geom.type === 'MultiLineString') {
      for (const line of geom.coordinates) map.streets.push({ line: line as LngLat[], ...street });
    }
  }
  return map;
}

function boxAround(lines: LngLat[][]): [number, number, number, number] {
  let [west, south, east, north] = [Infinity, Infinity, -Infinity, -Infinity];
  for (const [lon, lat] of lines.flat()) {
    west = Math.min(west, lon);
    east = Math.max(east, lon);
    south = Math.min(south, lat);
    north = Math.max(north, lat);
  }
  const marginLat = MAP_MARGIN_METERS / 111_320;
  const marginLon = marginLat / Math.cos((south * Math.PI) / 180);
  return [west - marginLon, south - marginLat, east + marginLon, north + marginLat];
}
