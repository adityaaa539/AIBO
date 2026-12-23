import { LOOPS, MAX_DISTANCE, MIN_DISTANCE } from './config.js';
import type { LoopRequest } from './heigit.js';
import { isSameLoop, measure } from './measure.js';
import { ServiceError, type AreaMap, type LngLat, type MeasuredLoop, type Problem } from './types.js';

type Loop = Pick<MeasuredLoop, 'line' | 'distanceMeters'>;

interface Services {
  fetchLoop(request: LoopRequest): Promise<Loop>;
  fetchAreaMap(lines: LngLat[][]): Promise<AreaMap>;
}

const STATUS: Record<Problem, number> = {
  'invalid-request': 400,
  'no-street-nearby': 404,
  'no-loops': 404,
  busy: 429,
  'daily-limit': 503,
  unavailable: 502,
};

const reply = (body: unknown, status = 200) =>
  Response.json(body, { status, headers: { 'Cache-Control': 'no-store' } });

/** About 100 m. The app rounds too; doing it here as well means it cannot be forgotten. */
const rounded = (degrees: number) => Math.round(degrees * 1000) / 1000;

async function readRequest(request: Request) {
  const body = await request.json().catch(() => null);
  const within = (value: unknown, least: number, most: number): value is number =>
    typeof value === 'number' && value >= least && value <= most;
  const { latitude, longitude, distanceMeters } = body ?? {};
  if (
    !within(latitude, -90, 90) ||
    !within(longitude, -180, 180) ||
    !within(distanceMeters, MIN_DISTANCE, MAX_DISTANCE)
  ) {
    throw new ServiceError('invalid-request');
  }
  return { start: [rounded(longitude), rounded(latitude)] as LngLat, distanceMeters };
}

async function findLoops(start: LngLat, wanted: number, services: Services): Promise<Loop[]> {
  const meters = Math.round(wanted * LOOPS.askFor);
  const results = await Promise.allSettled(
    LOOPS.seeds.map((seed) => services.fetchLoop({ start, meters, seed })),
  );
  const found = results.flatMap((r) => (r.status === 'fulfilled' ? [r.value] : []));
  if (found.length === 0) throw (results[0] as PromiseRejectedResult).reason;

  const offBy = (loop: Loop) => Math.abs(loop.distanceMeters - wanted);
  const loops: Loop[] = [];
  for (const loop of found.sort((a, b) => offBy(a) - offBy(b))) {
    const ratio = loop.distanceMeters / wanted;
    if (ratio < LOOPS.shortest || ratio > LOOPS.longest) continue;
    if (!loops.some((other) => isSameLoop(other.line, loop.line))) loops.push(loop);
  }
  if (loops.length === 0) throw new ServiceError('no-loops');
  return loops;
}

export function createHandler(services: Services) {
  return async (request: Request): Promise<Response> => {
    try {
      const { start, distanceMeters } = await readRequest(request);
      const loops = await findLoops(start, distanceMeters, services);
      const map = await services.fetchAreaMap(loops.map((loop) => loop.line)).catch((error: unknown) => {
        logFailure('Map data', error);
        return null;
      });
      return reply({
        loops: loops.map((loop): MeasuredLoop => ({
          ...loop,
          surroundings: map && measure(loop.line, map),
        })),
      });
    } catch (error) {
      const problem = error instanceof ServiceError ? error.problem : 'unavailable';
      if (STATUS[problem] >= 500) logFailure('Loops', error);
      return reply({ error: problem }, STATUS[problem]);
    }
  };
}

/** Logs the kind of failure only. Messages could contain a location. */
function logFailure(what: string, error: unknown) {
  const kind = error instanceof ServiceError ? error.problem : error instanceof Error ? error.name : 'unknown';
  console.error(`${what} failed: ${kind}`);
}
