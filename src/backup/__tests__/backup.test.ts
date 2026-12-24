import { at } from '@/domain/__tests__/helpers';
import { computeTrack } from '@/domain/track';
import { openTestDatabase } from '@/storage/__tests__/testDatabase';
import { openWalkRepository } from '@/storage/sqliteWalkRepository';
import type { WalkRepository } from '@/storage/types';

import { isBackupDue, restoreBackup, saveBackup } from '../backup';

const emptyApp = () => openWalkRepository(openTestDatabase());
const HOUR = 3_600_000;

/** Three activities with everything an activity can have, and one that is still being recorded. */
async function filledApp() {
  const repo = await emptyApp();
  const ride = await repo.start(0, 'ride');
  const points = Array.from({ length: 200 }, (_, i) => ({
    ...at(i * 3 + 0.123, i * 20.1, i / 7, i % 5 ? 4.300000190734863 : null),
    altitude: i % 3 ? 216.70001220703125 : null,
    altitudeAccuracy: 3,
    speed: i % 2 ? 6.1 : null,
  }));
  await repo.addPoints(ride, points.slice(0, 100));
  await repo.pause(ride, 300_000);
  await repo.resume(ride, 300_050);
  await repo.addPoints(ride, points.slice(100));
  await repo.finish(ride, 700_000);
  await repo.describe(ride, { name: 'Zum Café 🚲 "quoted"', notes: 'Line one\nLine two \\ end' });
  await repo.getShareId(ride);
  const walk = await repo.start(HOUR, 'walk');
  await repo.finish(walk, HOUR + 60_000);
  await repo.saveSteps(walk, { count: 123, sources: ['android'], readAt: HOUR + 90_000 });
  const hike = await repo.start(2 * HOUR, 'hike');
  // GPS time can be ahead of the clock of the phone.
  await repo.addPoints(hike, [at(7201, 0), at(7204, 5)]);
  await repo.finish(hike, 2 * HOUR + 3000);
  await repo.addHiddenPlaces([
    { place: { latitude: 1.1, longitude: 2.2 }, center: { latitude: 1.10001, longitude: 2.20002 } },
  ]);
  await repo.start(3 * HOUR, 'run');
  return repo;
}

/** Everything, without the numbers that only count inside one phone. */
async function contents(repo: WalkRepository) {
  const activities = [];
  for (const { id } of await repo.listFinished()) activities.push({ ...(await repo.get(id)), id: null });
  return { activities, places: await repo.listHiddenPlaces() };
}
async function fileOf(repo: WalkRepository) {
  let text = '';
  const files = { share: async (_: unknown, write: (add: (part: string) => Promise<void>) => Promise<void>) => write(async (part) => void (text += part)) };
  const ids = await saveBackup({ repository: repo, files });
  return { text, ids };
}

test('an empty app has everything after restoring', async () => {
  const old = await filledApp();
  const { text, ids } = await fileOf(old);
  expect(ids).toHaveLength(3);
  const fresh = await emptyApp();
  expect(await restoreBackup(fresh, text)).toEqual({ added: 3, known: 0 });
  expect(await contents(fresh)).toEqual(await contents(old));
  const [before, after] = [await old.listFinished(), await fresh.listFinished()];
  expect(after.map((w) => w.distanceMeters)).toEqual(before.map((w) => w.distanceMeters));
  expect(computeTrack((await fresh.get(after[2].id))!).distanceMeters).toBeGreaterThan(3500);
  expect(await fresh.findUnfinished()).toBeNull();
});

test('restoring twice changes nothing', async () => {
  const { text } = await fileOf(await filledApp());
  const fresh = await emptyApp();
  await restoreBackup(fresh, text);
  const once = await contents(fresh);
  expect(await restoreBackup(fresh, text)).toEqual({ added: 0, known: 3 });
  expect(await contents(fresh)).toEqual(once);
});

test('what is on the phone is kept, and what is missing is added', async () => {
  const repo = await filledApp();
  const { text } = await fileOf(repo);
  const [, walk, ride] = await repo.listFinished();
  await repo.describe(ride.id, { name: 'Newer name', notes: null });
  await repo.delete(walk.id);
  expect(await restoreBackup(repo, text)).toEqual({ added: 1, known: 2 });
  expect((await repo.listFinished()).map(({ name, startedAt }) => [name, startedAt])).toEqual([
    [null, 2 * HOUR],
    [null, HOUR],
    ['Newer name', 0],
  ]);
  expect((await repo.findUnfinished())?.startedAt).toBe(3 * HOUR);
});

describe('a file that cannot be used changes nothing', () => {
  let text: string;
  beforeAll(async () => void ({ text } = await fileOf(await filledApp())));
  const attempt = async (file: string) => {
    const fresh = await emptyApp();
    const result = await restoreBackup(fresh, file).catch((error: { kind?: string }) => error.kind);
    expect(await contents(fresh)).toEqual({ activities: [], places: [] });
    return result;
  };
  /** Puts in a value and makes the checksum right again, as someone who writes such a file would. */
  const forge = async (from: string | RegExp, to: string) => {
    const { checksum } = jest.requireActual<typeof import('../backupFile')>('../backupFile');
    const lines = text.trimEnd().split('\n');
    const body = `${lines.slice(0, -1).join('\n').replace(from, to)}\n`;
    expect(body).not.toBe(`${lines.slice(0, -1).join('\n')}\n`);
    return `${body}${JSON.stringify({ ...JSON.parse(lines.at(-1)!), checksum: checksum(body) })}\n`;
  };

  test('foreign', async () => {
    for (const file of ['', '\n', 'hello', '{}', '<?xml version="1.0"?><gpx/>', 'null\n1']) expect(await attempt(file)).toBe('foreign');
  });

  test('cut off, also between two activities', async () => {
    const lines = text.trimEnd().split('\n');
    expect(await attempt(text.slice(0, text.length / 2))).toBe('damaged');
    expect(await attempt(lines.slice(0, -1).join('\n') + '\n')).toBe('damaged');
    expect(await attempt([lines[0], lines.at(-1)].join('\n') + '\n')).toBe('damaged');
  });

  test('a single changed digit', async () => {
    const i = text.indexOf('216.7');
    expect(await attempt(`${text.slice(0, i)}3${text.slice(i + 1)}`)).toBe('damaged');
  });

  test('from a newer AIBO', async () => {
    expect(await attempt(await forge('"version":1', '"version":2'))).toBe('newer');
  });

  test('with values that make no sense', async () => {
    for (const [from, to] of [
      ['"sport":"walk"', '"sport":"fly"'],
      ['"sport":"walk"', '"sport":"toString"'],
      ['"startedAt":0', '"startedAt":"0"'],
      ['"startedAt":0', '"startedAt":null'],
      ['"count":123', '"count":-1'],
      ['"sources":["android"]', '"sources":[1]'],
      [/"shareId":"[^"]+"/, '"shareId":"\'; DROP TABLE walks"'],
      [/"points":\[\[[^,]+,[^,]+/, '"points":[[123,91'],
      [/"points":\[\[/, '"points":[[1],['],
      [/"latitude":1\.1,/, '"latitude":null,'],
    ] as const) {
      expect([to, await attempt(await forge(from, to))]).toEqual([to, 'damaged']);
    }
  });
});

describe('reminder', () => {
  test('knows which activities are in no backup, also after a change', async () => {
    const repo = await filledApp();
    const { ids } = await fileOf(repo);
    // Only the person knows whether the file was really kept.
    expect(await repo.getBackupState()).toEqual({ total: 3, missing: 3, since: 700_000 });
    await repo.markBackedUp(ids);
    expect(await repo.getBackupState()).toEqual({ total: 3, missing: 0, since: null });
    await repo.describe(ids[0], { name: 'New', notes: null });
    const { missing, since } = await repo.getBackupState();
    expect(missing).toBe(1);
    expect(Math.abs(since! - Date.now())).toBeLessThan(5000);
  });

  test('what was restored is in a backup', async () => {
    const { text } = await fileOf(await filledApp());
    const fresh = await emptyApp();
    await restoreBackup(fresh, text);
    expect(await fresh.getBackupState()).toEqual({ total: 3, missing: 0, since: null });
  });

  test('comes after two weeks', () => {
    const day = 24 * HOUR;
    expect(isBackupDue({ total: 2, missing: 0, since: null }, 100 * day)).toBe(false);
    expect(isBackupDue({ total: 2, missing: 2, since: 90 * day }, 100 * day)).toBe(false);
    expect(isBackupDue({ total: 2, missing: 2, since: 86 * day }, 100 * day)).toBe(true);
  });
});

test('nothing to save', async () => {
  const share = jest.fn();
  expect(await saveBackup({ repository: await emptyApp(), files: { share } })).toEqual([]);
  expect(share).not.toHaveBeenCalled();
});

test('activities from version 0.8 are in no backup yet', async () => {
  const { migrate, MIGRATIONS } = jest.requireActual<typeof import('@/storage/migrations')>('@/storage/migrations');
  const db = openTestDatabase();
  await migrate(db, MIGRATIONS.slice(0, 4));
  await db.execAsync("INSERT INTO walks (status, started_at, ended_at) VALUES ('finished', 0, 9000)");
  expect(await (await openWalkRepository(db)).getBackupState()).toEqual({ total: 1, missing: 1, since: 9000 });
});
