import type { MeasuredLoop, Suggestion, Surroundings, TimeOfDay } from './types';

const LOOPS_TO_SHOW = 3;

/** Higher is better. Missing data never earns anything. */
const SCORES: Record<TimeOfDay, (s: Surroundings) => number> = {
  morning: (s) => s.green - s.mainRoad,
  evening: (s) => s.lit - s.unlit - s.greenNotLit - s.mainRoad / 2,
};

export function bestLoops(loops: MeasuredLoop[], time: TimeOfDay): Suggestion[] {
  const score = ({ surroundings }: MeasuredLoop) =>
    surroundings ? SCORES[time](surroundings) : -Infinity;
  return [...loops]
    .sort((a, b) => (score(a) === score(b) ? 0 : score(b) - score(a)))
    .slice(0, LOOPS_TO_SHOW)
    .map(({ line, distanceMeters, surroundings }) => ({
      line: line.map(([longitude, latitude]) => ({ latitude, longitude })),
      distanceMeters,
      reasons: REASONS[time](surroundings),
    }));
}

const percent = (share: number) => Math.round(share * 100);

const mainRoadReason = ({ mainRoad }: Surroundings) =>
  percent(mainRoad) > 0 ? `${percent(mainRoad)}% along main roads` : 'Away from main roads';

const REASONS: Record<TimeOfDay, (s: Surroundings | null) => string[]> = {
  morning: (s) =>
    s
      ? [
          percent(s.green) > 0
            ? `${percent(s.green)}% beside parks, woods or water`
            : 'No parks, woods or water nearby on the map',
          mainRoadReason(s),
        ]
      : ['Parks and main roads unknown'],

  evening: (s) => {
    if (!s) return ['Street lighting, parks and main roads unknown'];
    const reasons: string[] = [];
    if (percent(s.lightingUnknown) === 100) {
      reasons.push('Street lighting unknown');
    } else {
      reasons.push(`${percent(s.lit)}% on streets mapped as lit`);
      if (percent(s.unlit) > 0) reasons.push(`${percent(s.unlit)}% mapped as unlit`);
      if (percent(s.lightingUnknown) > 0) {
        reasons.push(`Lighting unknown for ${percent(s.lightingUnknown)}%`);
      }
    }
    if (percent(s.greenNotLit) > 0) {
      reasons.push(`${percent(s.greenNotLit)}% in or beside green areas not mapped as lit`);
    }
    return [...reasons, mainRoadReason(s)];
  },
};
