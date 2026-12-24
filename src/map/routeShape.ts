import type { Place } from '@/domain/types';

type LngLat = [longitude: number, latitude: number];

export function toRouteShape(lines: Place[][]): GeoJSON.Feature<GeoJSON.MultiLineString> {
  return {
    type: 'Feature',
    properties: {},
    geometry: {
      type: 'MultiLineString',
      coordinates: lines.map((line) => line.map((p): LngLat => [p.longitude, p.latitude])),
    },
  };
}

/** West, south, east, north. Null when there is nothing to show. */
export function boundsOf(lines: Place[][]): [number, number, number, number] | null {
  const points = lines.flat();
  if (points.length === 0) return null;
  let [west, south, east, north] = [Infinity, Infinity, -Infinity, -Infinity];
  for (const { longitude, latitude } of points) {
    west = Math.min(west, longitude);
    east = Math.max(east, longitude);
    south = Math.min(south, latitude);
    north = Math.max(north, latitude);
  }
  return [west, south, east, north];
}

export const toPointShape = ({ latitude, longitude }: Place): GeoJSON.Feature<GeoJSON.Point> => ({
  type: 'Feature',
  properties: {},
  geometry: { type: 'Point', coordinates: [longitude, latitude] },
});
