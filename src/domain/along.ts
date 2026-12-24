import { CLIMB_RULES, CHART_RULES, SPLIT_RULES } from './config';
import type { Sport } from './sports';
import { trackRecording } from './track';
import type { GeoPoint, Recording, Segment } from './types';

/** A movement that counted for the distance. */
interface Move {
  startedAt: number;
  endedAt: number;
  /** Distance of the whole activity before and after it. */
  from: number;
  to: number;
}
/** Recorded without a pause and without losing the signal. */
interface Stretch {
  readings: GeoPoint[];
  moves: Move[];
}
/** How an activity went on along the way. */
export interface Along {
  sport: Sport;
  stretches: Stretch[];
  segments: Segment[];
  endedAt: number;
}

export interface Split {
  meters: number;
  /** Without pauses. */
  durationMs: number;
  /** False for the shorter part at the end. */
  isWhole: boolean;
}

export interface ChartSample {
  time: number;
  meters: number;
  metersPerSecond: number;
  /** Metres above the first height, or null when unknown. */
  height: number | null;
  place: GeoPoint;
  /** Samples with different numbers are not joined by a line. */
  stretch: number;
}

/** Uses the same rules as the distance, so all numbers of an activity fit together. */
export function readAlong({ sport, segments, endedAt }: Recording & { endedAt: number }): Along {
  const stretches: Stretch[] = [];
  let meters = 0;
  let current: Stretch | null = null;
  trackRecording(
    { sport, segments },
    {
      onBreak: () => (current = null),
      onReading: (point) => {
        if (!current) stretches.push((current = { readings: [], moves: [] }));
        current.readings.push(point);
      },
      onMove: (start, end, moved) => {
        current?.moves.push({ startedAt: start.time, endedAt: end.time, from: meters, to: meters + moved });
        meters += moved;
      },
    },
  );
  return { sport, stretches, segments, endedAt };
}

const between = (value: number, from: number, to: number, start: number, end: number) =>
  to === from ? end : start + ((value - from) / (to - from)) * (end - start);

/** The time for each kilometre, or for every 5 km of a long activity. */
export function splitsOf({ stretches, segments, endedAt }: Along): Split[] {
  const moves = stretches.flatMap((stretch) => stretch.moves);
  const total = moves.at(-1)?.to ?? 0;
  if (total === 0) return [];
  const length = total > SPLIT_RULES.longFromMeters ? SPLIT_RULES.longPartMeters : SPLIT_RULES.partMeters;

  /** Recording time up to a moment, without pauses. */
  const activeUntil = (time: number) =>
    segments.reduce(
      (sum, segment) => sum + Math.max(0, Math.min(time, segment.endedAt ?? endedAt) - segment.startedAt),
      0,
    );
  const splits: Split[] = [];
  let before = 0;
  const close = (time: number, meters: number, isWhole: boolean) => {
    const active = activeUntil(time);
    splits.push({ meters, durationMs: active - before, isWhole });
    before = active;
  };
  for (const { from, to, startedAt, endedAt: until } of moves) {
    for (let next = (splits.length + 1) * length; next <= to; next += length) {
      close(between(next, from, to, startedAt, until), length, true);
    }
  }
  const rest = total - splits.length * length;
  if (rest > 0 || activeUntil(endedAt) > before) close(endedAt, rest, false);
  return splits;
}

/** Averages over a while. In detail, the errors of GPS look like changes of speed that never happened. */
export function chartSamples({ sport, stretches }: Along): { samples: ChartSample[]; windowMs: number } {
  const windowMs = CHART_RULES.windowMs[sport];
  const samples: ChartSample[] = [];
  const isUsable = ({ altitude, altitudeAccuracy }: GeoPoint) =>
    altitude !== null && altitudeAccuracy !== null && altitudeAccuracy <= CLIMB_RULES.maxErrorMeters;
  const readings = stretches.flatMap((stretch) => stretch.readings);
  const knowsHeight = readings.filter(isUsable).length >= readings.length * CLIMB_RULES.minUsableShare;
  const lasts = ({ readings: all }: Stretch) => all[all.length - 1].time - all[0].time;
  // Any shorter, and all values would come from nearly the same readings.
  if (stretches.reduce((sum, stretch) => sum + lasts(stretch), 0) < 2 * windowMs) return { samples, windowMs };
  let ground: number | null = null;
  let reached = 0;

  stretches.forEach((stretch, index) => {
    const { moves } = stretch;
    const begin = stretch.readings[0].time;
    const end = stretch.readings[stretch.readings.length - 1].time;
    const already = reached;
    reached = moves.at(-1)?.to ?? already;
    if (lasts(stretch) < windowMs / 2) return;

    /** Distance at a moment. Moments must come in order for each of these. */
    const distance = () => {
      let i = 0;
      return (time: number) => {
        while (i < moves.length && moves[i].endedAt <= time) i++;
        const passed = i > 0 ? moves[i - 1].to : already;
        const move = moves[i];
        return move && move.startedAt < time
          ? between(time, move.startedAt, move.endedAt, move.from, move.to)
          : passed;
      };
    };
    const [atStart, atEnd, atMiddle] = [distance(), distance(), distance()];
    const window = Math.min(windowMs, end - begin);
    const count = Math.max(1, Math.round((end - begin) / CHART_RULES.everyMs));
    let nearest = 0;
    let [first, last] = [0, 0];
    for (let i = 0; i <= count; i++) {
      const time = begin + ((end - begin) * i) / count;
      // Near an end the window stays complete and is no longer centred.
      const from = Math.min(Math.max(time - window / 2, begin), end - window);
      const all = stretch.readings;
      while (nearest < all.length - 1 && Math.abs(all[nearest + 1].time - time) <= Math.abs(all[nearest].time - time)) nearest++;

      while (all[first].time < time - CLIMB_RULES.averageOverMs / 2) first++;
      while (last < all.length && all[last].time <= time + CLIMB_RULES.averageOverMs / 2) last++;
      const heights = knowsHeight ? all.slice(first, last).filter(isUsable) : [];
      const height = heights.length > 0 ? heights.reduce((sum, p) => sum + p.altitude!, 0) / heights.length : null;
      ground ??= height;

      samples.push({
        time,
        meters: atMiddle(time),
        metersPerSecond: (atEnd(from + window) - atStart(from)) / (window / 1000),
        height: height === null || ground === null ? null : height - ground,
        place: all[nearest],
        stretch: index,
      });
    }
  });
  return { samples, windowMs };
}
