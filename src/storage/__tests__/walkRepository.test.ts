import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { at } from '@/domain/__tests__/helpers';

import { migrate, MIGRATIONS } from '../migrations';
import { openWalkRepository } from '../sqliteWalkRepository';
import { openTestDatabase } from './testDatabase';

const setup = async () => {
  const db = openTestDatabase();
  return { db, repo: await openWalkRepository(db) };
};
const count = async (db: ReturnType<typeof openTestDatabase>, table: string) =>
  (await db.getFirstAsync<{ n: number }>(`SELECT count(*) AS n FROM ${table}`, []))?.n;

test('keeps a walk with its pause and raw points', async () => {
  const { repo } = await setup();
  const id = await repo.start(0, 'walk');
  await repo.addPoints(id, [at(1, 0), at(4, 4)]);
  await repo.pause(id, 10_000);
  await repo.resume(id, 60_000);
  await repo.addPoints(id, [at(61, 50, 3, null)]);
  await repo.finish(id, 70_000);

  expect(await repo.get(id)).toEqual({
    id,
    name: null,
    notes: null,
    sport: 'walk',
    status: 'finished',
    startedAt: 0,
    endedAt: 70_000,
    steps: null,
    shareId: null,
    segments: [
      { startedAt: 0, endedAt: 10_000, points: [at(1, 0), at(4, 4)] },
      { startedAt: 60_000, endedAt: 70_000, points: [at(61, 50, 3, null)] },
    ],
  });
});

test('keeps altitude and speed for later, and unknown ones as unknown', async () => {
  const { db, repo } = await setup();
  const id = await repo.start(0, 'walk');
  await repo.addPoints(id, [{ ...at(1, 0), altitude: 216.5, altitudeAccuracy: 3, speed: 1.4 }, at(4, 4)]);
  expect(
    await db.getAllAsync('SELECT altitude, altitude_accuracy, speed FROM points ORDER BY time', []),
  ).toEqual([
    { altitude: 216.5, altitude_accuracy: 3, speed: 1.4 },
    { altitude: null, altitude_accuracy: null, speed: null },
  ]);
  expect((await repo.get(id))?.segments[0].points).toMatchObject([
    { altitude: 216.5, altitudeAccuracy: 3, speed: 1.4 },
    { altitude: null, altitudeAccuracy: null, speed: null },
  ]);
});

test('a phone with walks from version 0.5 keeps them', async () => {
  const db = openTestDatabase();
  await migrate(db, MIGRATIONS.slice(0, 2));
  await db.execAsync(`
    INSERT INTO walks (id, status, started_at, ended_at, share_id) VALUES (1, 'finished', 0, 9000, 'shared');
    INSERT INTO segments (id, walk_id, started_at, ended_at) VALUES (1, 1, 0, 9000);
    INSERT INTO points VALUES (1, 1000, 52, 13, 5);
  `);
  const repo = await openWalkRepository(db);
  expect(await repo.get(1)).toMatchObject({
    shareId: 'shared',
    segments: [{ points: [{ time: 1000, latitude: 52, longitude: 13, accuracy: 5, altitude: null }] }],
  });
});

test('activities from version 0.7 are walks and keep their distance', async () => {
  const db = openTestDatabase();
  await migrate(db, MIGRATIONS.slice(0, 3));
  await db.execAsync(`
    INSERT INTO walks (id, status, started_at, ended_at, distance_m, distance_rules_version)
      VALUES (1, 'finished', 0, 9000, 1234.5, 1);
    INSERT INTO segments (id, walk_id, started_at, ended_at) VALUES (1, 1, 0, 9000);
  `);
  const repo = await openWalkRepository(db);
  expect(await repo.listFinished()).toEqual([
    { id: 1, name: null, sport: 'walk', startedAt: 0, durationMs: 9000, distanceMeters: 1234.5 },
  ]);
});

test('points from version 0.7 with 0 for a missing value become unknown, and count no longer', async () => {
  const db = openTestDatabase();
  await migrate(db, MIGRATIONS.slice(0, 3));
  await db.execAsync(`
    INSERT INTO walks (id, status, started_at, ended_at, distance_m, distance_rules_version)
      VALUES (1, 'finished', 0, 9000, 111, 1), (2, 'finished', 10000, 19000, 222, 1);
    INSERT INTO segments (id, walk_id, started_at, ended_at) VALUES (1, 1, 0, 9000), (2, 2, 10000, 19000);
    INSERT INTO points VALUES (1, 1000, 52, 13, 0, 0, 0, 0), (1, 5000, 52.0001, 13, 0, 31, 4, 1),
      (2, 11000, 52, 13, 5, 30, 4, 1);
  `);
  const repo = await openWalkRepository(db);
  expect(await db.getAllAsync('SELECT accuracy, altitude, altitude_accuracy, speed FROM points ORDER BY time', [])).toEqual([
    { accuracy: null, altitude: null, altitude_accuracy: null, speed: 0 },
    { accuracy: null, altitude: 31, altitude_accuracy: 4, speed: 1 },
    { accuracy: 5, altitude: 30, altitude_accuracy: 4, speed: 1 },
  ]);
  const distances = (await repo.listFinished()).map(({ distanceMeters }) => distanceMeters);
  expect(distances).toEqual([222, 0]);
});

test('keeps the sport and measures by its rules', async () => {
  const { repo } = await setup();
  const id = await repo.start(0, 'ride');
  // 60 km/h
  await repo.addPoints(id, Array.from({ length: 21 }, (_, i) => at(i * 3, i * 50)));
  await repo.finish(id, 60_000);
  expect((await repo.get(id))?.sport).toBe('ride');
  expect(await repo.listFinished()).toMatchObject([{ sport: 'ride', distanceMeters: expect.closeTo(1000, 0) }]);
});

test('finishing a paused walk ends it when it was paused', async () => {
  const { repo } = await setup();
  const id = await repo.start(0, 'walk');
  await repo.pause(id, 10_000);
  await repo.finish(id, 99_000);
  expect((await repo.get(id))?.endedAt).toBe(10_000);
});

test('stores inaccurate points too, so filtering can improve later', async () => {
  const { repo } = await setup();
  const id = await repo.start(0, 'walk');
  await repo.addPoints(id, [at(1, 0, 0, 500)]);
  expect((await repo.get(id))?.segments[0].points).toHaveLength(1);
});

test('files late points under the right segment', async () => {
  const { repo } = await setup();
  const id = await repo.start(0, 'walk');
  await repo.pause(id, 10_000);
  await repo.resume(id, 60_000);
  await repo.addPoints(id, [at(5, 0), at(65, 9)]);
  const walk = await repo.get(id);
  expect(walk?.segments.map((s) => s.points.map((p) => p.time))).toEqual([[5000], [65_000]]);
});

test('ignores points from before the walk and from a pause', async () => {
  const { repo } = await setup();
  const id = await repo.start(1000, 'walk');
  await repo.pause(id, 10_000);
  await repo.addPoints(id, [at(0, 0), at(20, 0)]);
  expect((await repo.get(id))?.segments[0].points).toEqual([]);
});

test('ignores a point that arrives twice', async () => {
  const { repo } = await setup();
  const id = await repo.start(0, 'walk');
  await repo.addPoints(id, [at(1, 0)]);
  await repo.addPoints(id, [at(1, 0), at(4, 4)]);
  expect((await repo.get(id))?.segments[0].points).toHaveLength(2);
});

test('takes a large batch of points at once', async () => {
  const { repo } = await setup();
  const id = await repo.start(0, 'walk');
  await repo.addPoints(id, Array.from({ length: 5000 }, (_, i) => at(i + 1, i)));
  expect((await repo.get(id))?.segments[0].points).toHaveLength(5000);
});

test('finds an unfinished walk after the app was closed', async () => {
  const folder = mkdtempSync(join(tmpdir(), 'aibo-'));
  const path = join(folder, 'walks.db');
  const before = openTestDatabase(path);
  const id = await (await openWalkRepository(before)).start(0, 'walk');
  before.close();

  const after = openTestDatabase(path);
  const walk = await (await openWalkRepository(after)).findUnfinished();
  after.close();
  rmSync(folder, { recursive: true });
  expect(walk).toMatchObject({ id, status: 'recording' });
});

test('allows only one unfinished walk', async () => {
  const { db, repo } = await setup();
  await repo.start(0, 'walk');
  await expect(repo.start(5, 'walk')).rejects.toThrow();
  expect(await count(db, 'walks')).toBe(1);
  expect(await count(db, 'segments')).toBe(1);
});

test('lists finished walks, newest first, with distance and active time', async () => {
  const { repo } = await setup();
  const older = await repo.start(0, 'walk');
  await repo.addPoints(older, Array.from({ length: 21 }, (_, i) => at(i * 3, i * 4.2)));
  await repo.finish(older, 60_000);
  const newer = await repo.start(100_000, 'walk');
  await repo.finish(newer, 130_000);
  await repo.start(200_000, 'walk');

  const list = await repo.listFinished();
  expect(list).toEqual([
    { id: newer, name: null, sport: 'walk', startedAt: 100_000, durationMs: 30_000, distanceMeters: 0 },
    { id: older, name: null, sport: 'walk', startedAt: 0, durationMs: 60_000, distanceMeters: expect.closeTo(84, 0) },
  ]);
});

test('calculates saved distances again when the rules have changed', async () => {
  const { db, repo } = await setup();
  const id = await repo.start(0, 'walk');
  await repo.addPoints(id, Array.from({ length: 21 }, (_, i) => at(i * 3, i * 4.2)));
  await repo.finish(id, 60_000);
  await repo.listFinished();
  await db.runAsync('UPDATE walks SET distance_m = 1, distance_rules_version = 0', []);
  expect((await repo.listFinished())[0].distanceMeters).toBeCloseTo(84, 0);
});

test('updates the distance when a point arrives after the walk was listed', async () => {
  const { repo } = await setup();
  const id = await repo.start(0, 'walk');
  await repo.addPoints(id, [at(3, 0)]);
  await repo.finish(id, 60_000);
  await repo.listFinished();
  await repo.addPoints(id, [at(12, 12)]);
  expect((await repo.listFinished())[0].distanceMeters).toBeCloseTo(12, 0);
});

test('saves steps', async () => {
  const { repo } = await setup();
  const id = await repo.start(0, 'walk');
  await repo.finish(id, 1000);
  const steps = { count: 1234, sources: ['android'], readAt: 5000 };
  await repo.saveSteps(id, steps);
  expect((await repo.get(id))?.steps).toEqual(steps);
});

test('deleting a walk removes its points and leaves other walks', async () => {
  const { db, repo } = await setup();
  const gone = await repo.start(0, 'walk');
  await repo.addPoints(gone, [at(1, 0)]);
  await repo.finish(gone, 5000);
  const kept = await repo.start(10_000, 'walk');
  await repo.addPoints(kept, [at(11, 0)]);
  await repo.delete(gone);
  expect(await repo.get(gone)).toBeNull();
  expect(await count(db, 'points')).toBe(1);
  expect(await repo.get(kept)).not.toBeNull();
});

test('deleting everything leaves no location data', async () => {
  const { db, repo } = await setup();
  const id = await repo.start(0, 'walk');
  await repo.addPoints(id, [at(1, 0)]);
  await repo.finish(id, 5000);
  await repo.deleteAll();
  for (const table of ['walks', 'segments', 'points']) expect(await count(db, table)).toBe(0);
});

describe('sharing', () => {
  const home = { latitude: 1.2, longitude: 3.4 };
  const hidden = { place: home, center: { latitude: 1.2001, longitude: 3.4001 } };

  test('gives a walk one random id and keeps it, so sharing again cannot make a second copy', async () => {
    const { repo } = await setup();
    const id = await repo.start(0, 'walk');
    const shareId = await repo.getShareId(id);
    expect(shareId).toMatch(/^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/);
    expect((await repo.get(id))?.shareId).toBe(shareId);
    expect(await repo.getShareId(id)).toBe(shareId);
    await repo.finish(id, 1);
    expect(await repo.getShareId(await repo.start(5, 'walk'))).not.toBe(shareId);
  });

  test('remembers hidden places, and forgets them with all walks', async () => {
    const { db, repo } = await setup();
    expect(await repo.listHiddenPlaces()).toEqual([]);
    await repo.addHiddenPlaces([hidden]);
    await repo.addHiddenPlaces([]);
    expect(await repo.listHiddenPlaces()).toEqual([hidden]);
    await repo.deleteAll();
    expect(await count(db, 'hidden_places')).toBe(0);
  });
});

describe('name and notes', () => {
  test('are kept, shown in the list, and can be removed again', async () => {
    const repo = await openWalkRepository(openTestDatabase());
    const id = await repo.start(0, 'walk');
    await repo.finish(id, 9000);
    expect(await repo.get(id)).toMatchObject({ name: null, notes: null });
    await repo.describe(id, { name: 'Around the lake', notes: 'Two swans.\nWindy.' });
    expect(await repo.get(id)).toMatchObject({ name: 'Around the lake', notes: 'Two swans.\nWindy.' });
    expect(await repo.listFinished()).toMatchObject([{ name: 'Around the lake' }]);
    await repo.describe(id, { name: null, notes: null });
    expect(await repo.get(id)).toMatchObject({ name: null, notes: null });
  });

  test('activities from version 0.8 have none', async () => {
    const db = openTestDatabase();
    await migrate(db, MIGRATIONS.slice(0, 4));
    await db.execAsync("INSERT INTO walks (id, status, started_at, ended_at, sport) VALUES (1, 'finished', 0, 9000, 'ride')");
    const repo = await openWalkRepository(db);
    expect(await repo.get(1)).toMatchObject({ sport: 'ride', name: null, notes: null });
  });
});
