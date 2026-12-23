import { LOOPS, MEASURE } from './config.js';
import type { AreaMap, LngLat, Surroundings } from './types.js';

/** Metres east and north of a reference point. Accurate enough within a few kilometres. */
type XY = [x: number, y: number];
type Edge<T> = { a: XY; b: XY; data: T };

const METERS_PER_DEGREE = 111_195;

function projector([lon0, lat0]: LngLat) {
  const scale = METERS_PER_DEGREE * Math.cos((lat0 * Math.PI) / 180);
  return ([lon, lat]: LngLat): XY => [(lon - lon0) * scale, (lat - lat0) * METERS_PER_DEGREE];
}

function sampleEvery(line: XY[], spacing: number): XY[] {
  const samples: XY[] = [];
  let untilNext = 0;
  for (let i = 1; i < line.length; i++) {
    const [a, b] = [line[i - 1], line[i]];
    const length = Math.hypot(b[0] - a[0], b[1] - a[1]);
    let along = untilNext;
    for (; along < length; along += spacing) {
      const t = along / length;
      samples.push([a[0] + t * (b[0] - a[0]), a[1] + t * (b[1] - a[1])]);
    }
    untilNext = along - length;
  }
  return samples;
}

function distanceToEdge([x, y]: XY, a: XY, b: XY): number {
  const [dx, dy] = [b[0] - a[0], b[1] - a[1]];
  const lengthSquared = dx * dx + dy * dy;
  const t = lengthSquared === 0 ? 0 : ((x - a[0]) * dx + (y - a[1]) * dy) / lengthSquared;
  const clamped = Math.max(0, Math.min(1, t));
  return Math.hypot(x - a[0] - clamped * dx, y - a[1] - clamped * dy);
}

/** Finds edges near a point without looking at every edge of the map. */
class EdgeIndex<T> {
  private readonly cells = new Map<string, Edge<T>[]>();

  constructor(private readonly reach: number) {}

  add(line: XY[], data: T) {
    for (let i = 1; i < line.length; i++) {
      const edge = { a: line[i - 1], b: line[i], data };
      const [x1, x2] = this.range(edge.a[0], edge.b[0]);
      const [y1, y2] = this.range(edge.a[1], edge.b[1]);
      for (let x = x1; x <= x2; x++) {
        for (let y = y1; y <= y2; y++) {
          const key = `${x},${y}`;
          const cell = this.cells.get(key);
          if (cell) cell.push(edge);
          else this.cells.set(key, [edge]);
        }
      }
    }
  }

  nearest(point: XY, accept: (data: T) => boolean = () => true): T | null {
    let best: T | null = null;
    let bestDistance = this.reach;
    const key = `${Math.floor(point[0] / this.reach)},${Math.floor(point[1] / this.reach)}`;
    for (const { a, b, data } of this.cells.get(key) ?? []) {
      if (!accept(data)) continue;
      const distance = distanceToEdge(point, a, b);
      if (distance <= bestDistance) {
        if (distance < bestDistance || best === null) best = data;
        bestDistance = distance;
      }
    }
    return best;
  }

  /** Cells an edge can matter to: its own extent, widened by the reach. */
  private range(from: number, to: number): [number, number] {
    return [
      Math.floor((Math.min(from, to) - this.reach) / this.reach),
      Math.floor((Math.max(from, to) + this.reach) / this.reach),
    ];
  }
}

function isInside([x, y]: XY, rings: XY[][]): boolean {
  let inside = false;
  for (const ring of rings) {
    for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
      const [[xi, yi], [xj, yj]] = [ring[i], ring[j]];
      if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside;
    }
  }
  return inside;
}

export function measure(line: LngLat[], map: AreaMap): Surroundings {
  const project = projector(line[0]);
  const samples = sampleEvery(line.map(project), MEASURE.sampleEvery);

  const streets = new EdgeIndex<AreaMap['streets'][number]>(MEASURE.streetWithin);
  const mainRoads = new EdgeIndex<true>(MEASURE.mainRoadWithin);
  for (const street of map.streets) {
    const projected = street.line.map(project);
    streets.add(projected, street);
    if (street.main) mainRoads.add(projected, true);
  }

  const greenEdges = new EdgeIndex<true>(MEASURE.greenWithin);
  const greenAreas = map.green.map((polygon) => {
    const rings = polygon.map((ring) => ring.map(project));
    rings.forEach((ring) => greenEdges.add(ring, true));
    const xs = rings[0].map(([x]) => x);
    const ys = rings[0].map(([, y]) => y);
    const least = (values: number[]) => values.reduce((a, b) => Math.min(a, b), Infinity);
    const most = (values: number[]) => values.reduce((a, b) => Math.max(a, b), -Infinity);
    return { rings, west: least(xs), east: most(xs), south: least(ys), north: most(ys) };
  });
  const isGreen = (point: XY) =>
    greenEdges.nearest(point) !== null ||
    greenAreas.some(
      ({ rings, west, east, south, north }) =>
        point[0] >= west &&
        point[0] <= east &&
        point[1] >= south &&
        point[1] <= north &&
        isInside(point, rings),
    );

  const count = { green: 0, mainRoad: 0, lit: 0, unlit: 0, lightingUnknown: 0, greenNotLit: 0 };
  for (const sample of samples) {
    const lighting = streets.nearest(sample)?.lighting ?? 'unknown';
    count[lighting === 'unknown' ? 'lightingUnknown' : lighting]++;
    if (mainRoads.nearest(sample)) count.mainRoad++;
    if (isGreen(sample)) {
      count.green++;
      if (lighting !== 'lit') count.greenNotLit++;
    }
  }
  const total = Math.max(1, samples.length);
  return {
    green: count.green / total,
    mainRoad: count.mainRoad / total,
    lit: count.lit / total,
    unlit: count.unlit / total,
    lightingUnknown: count.lightingUnknown / total,
    greenNotLit: count.greenNotLit / total,
  };
}

export function isSameLoop(a: LngLat[], b: LngLat[]): boolean {
  const project = projector(a[0]);
  const places = (line: LngLat[]) =>
    new Set(
      sampleEvery(line.map(project), 10).map(([x, y]) => `${Math.round(x / 40)},${Math.round(y / 40)}`),
    );
  const [placesA, placesB] = [places(a), places(b)];
  const shared = [...placesA].filter((place) => placesB.has(place)).length;
  return shared / Math.max(1, Math.min(placesA.size, placesB.size)) > LOOPS.sameLoop;
}
