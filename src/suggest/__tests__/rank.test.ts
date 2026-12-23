import { bestLoops } from '../rank';
import type { MeasuredLoop, Surroundings } from '../types';

const nothing: Surroundings = {
  green: 0,
  mainRoad: 0,
  lit: 0,
  unlit: 0,
  lightingUnknown: 1,
  greenNotLit: 0,
};
const loop = (distanceMeters: number, surroundings: Partial<Surroundings> | null): MeasuredLoop => ({
  line: [[1, 2]],
  distanceMeters,
  surroundings: surroundings && { ...nothing, ...surroundings },
});
const lengths = (loops: { distanceMeters: number }[]) => loops.map((l) => l.distanceMeters);

test('morning prefers green and avoids main roads', () => {
  const loops = [loop(1, { mainRoad: 0.8 }), loop(2, { green: 0.6 }), loop(3, { green: 0.6, mainRoad: 0.4 })];
  expect(lengths(bestLoops(loops, 'morning'))).toEqual([2, 3, 1]);
});

test('evening prefers lit streets and avoids green areas that are not lit', () => {
  const loops = [
    loop(1, { green: 0.9, greenNotLit: 0.9 }),
    loop(2, { lit: 0.7, lightingUnknown: 0.3 }),
    loop(3, {}),
    loop(4, { unlit: 0.5, lightingUnknown: 0.5 }),
  ];
  expect(lengths(bestLoops(loops, 'evening'))).toEqual([2, 3, 4]);
});

test('shows at most three loops', () => {
  expect(bestLoops([1, 2, 3, 4, 5].map((n) => loop(n, {})), 'morning')).toHaveLength(3);
});

test('gives morning reasons', () => {
  const [first] = bestLoops([loop(1, { green: 0.62, mainRoad: 0.05 })], 'morning');
  expect(first.reasons).toEqual(['62% beside parks, woods or water', '5% along main roads']);
  const [none] = bestLoops([loop(1, {})], 'morning');
  expect(none.reasons).toEqual(['No parks, woods or water nearby on the map', 'Away from main roads']);
});

test('gives evening reasons and names what is unknown', () => {
  const [some] = bestLoops(
    [loop(1, { lit: 0.5, unlit: 0.2, lightingUnknown: 0.3, green: 0.4, greenNotLit: 0.1 })],
    'evening',
  );
  expect(some.reasons).toEqual([
    '50% on streets mapped as lit',
    '20% mapped as unlit',
    'Lighting unknown for 30%',
    '10% in or beside green areas not mapped as lit',
    'Away from main roads',
  ]);
  const [unknown] = bestLoops([loop(1, {})], 'evening');
  expect(unknown.reasons).toEqual(['Street lighting unknown', 'Away from main roads']);
});

test('missing map data is unknown, never good', () => {
  const [morning] = bestLoops([loop(1, null)], 'morning');
  expect(morning.reasons).toEqual(['Parks and main roads unknown']);
  const [evening] = bestLoops([loop(1, null)], 'evening');
  expect(evening.reasons).toEqual(['Street lighting, parks and main roads unknown']);
});

test('never calls a loop safe', () => {
  const all = [loop(1, null), loop(2, {}), loop(3, { lit: 1, lightingUnknown: 0 })];
  const words = (['morning', 'evening'] as const).flatMap((t) => bestLoops(all, t).flatMap((l) => l.reasons));
  expect(words.join(' ')).not.toMatch(/safe/i);
});
