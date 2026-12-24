import type { Place } from './types';

/** Enough for a thumbnail. */
const MOST_POINTS = 120;

/** An SVG path of the route, fitted into a square with north at the top. Empty if there is nothing to draw. */
export function tracePath(lines: Place[][], size: number, padding: number): string {
  const drawable = lines.filter((line) => line.length > 1);
  const places = drawable.flat();
  if (places.length === 0) return '';

  const latitudes = places.map(({ latitude }) => latitude);
  const [south, north] = [latitudes.reduce((a, b) => Math.min(a, b)), latitudes.reduce((a, b) => Math.max(a, b))];
  // A degree of longitude gets shorter towards the poles.
  const shrink = Math.cos((((south + north) / 2) * Math.PI) / 180);
  const eastings = places.map(({ longitude }) => longitude * shrink);
  const [west, east] = [eastings.reduce((a, b) => Math.min(a, b)), eastings.reduce((a, b) => Math.max(a, b))];

  const extent = Math.max(north - south, east - west) || 1;
  const scale = (size - 2 * padding) / extent;
  const x = (longitude: number) => (size / 2 + (longitude * shrink - (west + east) / 2) * scale).toFixed(1);
  const y = (latitude: number) => (size / 2 - (latitude - (south + north) / 2) * scale).toFixed(1);

  const step = Math.ceil(places.length / MOST_POINTS);
  return drawable
    .map((line) =>
      line
        .filter((_, i) => i % step === 0 || i === line.length - 1)
        .map(({ latitude, longitude }, i) => `${i === 0 ? 'M' : 'L'}${x(longitude)} ${y(latitude)}`)
        .join(''),
    )
    .join('');
}
