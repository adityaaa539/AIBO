import { at } from '@/domain/__tests__/helpers';
import { computeTrack } from '@/domain/track';
import type { Sport } from '@/domain/sports';
import { openWalkRepository } from '@/storage/sqliteWalkRepository';
import { openTestDatabase } from '@/storage/__tests__/testDatabase';
import type { WalkRepository } from '@/storage/types';

import type { LocationRecorder, RecorderProblem } from '../types';
import { createWalkSession } from '../walkSession';

class FakeRecorder implements LocationRecorder {
  running = false;
  sport: Sport | null = null;
  problem: RecorderProblem | null = null;
  failOnStart = false;
  isAllowed = async () => this.problem === null;
  isSwitchedOn = async () => true;
  prepare = async () => this.problem;
  start = async (sport: Sport) => {
    if (this.failOnStart) throw new Error('no service');
    this.sport = sport;
    this.running = true;
  };
  stop = async () => {
    this.running = false;
  };
}

const MINUTE = 60_000;

async function setup() {
  const repo = await openWalkRepository(openTestDatabase());
  const clock = { now: 0 };
  const recorder = new FakeRecorder();
  const launch = (withRecorder = recorder) =>
    createWalkSession({ repository: repo, recorder: withRecorder, now: () => clock.now });
  return { repo, clock, recorder, launch, session: launch() };
}
const onlyWalk = async (repo: WalkRepository) => (await repo.findUnfinished())!;

test('records a walk with a pause', async () => {
  const { repo, clock, recorder, session } = await setup();
  await session.open();
  expect(session.getState().phase).toBe('idle');

  expect(await session.start('walk')).toBeNull();
  expect(session.getState().phase).toBe('recording');
  expect(recorder.running).toBe(true);
  await session.receive([at(3, 0), at(6, 4)]);
  expect(session.getState().walk?.segments[0].points).toHaveLength(2);

  clock.now = 10_000;
  await session.pause();
  expect(session.getState().phase).toBe('paused');
  expect(recorder.running).toBe(false);

  clock.now = 50_000;
  expect(await session.resume()).toBeNull();
  expect(recorder.running).toBe(true);
  await session.receive([at(53, 9)]);

  clock.now = 60_000;
  const id = await session.finish();
  expect(recorder.running).toBe(false);
  expect(session.getState()).toEqual({ phase: 'idle', walk: null, track: null, heardAt: null });
  const walk = await repo.get(id!);
  expect(walk).toMatchObject({ status: 'finished', startedAt: 0, endedAt: 60_000 });
  expect(walk?.segments.map((s) => s.points.length)).toEqual([2, 1]);
});

test('records the chosen sport, also after the app was closed', async () => {
  const { repo, recorder, session, launch } = await setup();
  await session.open();
  await session.start('ride');
  expect(recorder.sport).toBe('ride');
  expect((await onlyWalk(repo)).sport).toBe('ride');
  recorder.sport = null;
  await launch().open();
  expect(recorder.sport).toBe('ride');
});

test.each<RecorderProblem>(['denied', 'approximate', 'switched-off'])(
  'does not start a walk when location is %s',
  async (problem) => {
    const { repo, recorder, session } = await setup();
    await session.open();
    recorder.problem = problem;
    expect(await session.start('walk')).toBe(problem);
    expect(session.getState().phase).toBe('idle');
    expect(await repo.findUnfinished()).toBeNull();
  },
);

test('leaves no empty walk behind when recording fails to start', async () => {
  const { repo, recorder, session } = await setup();
  await session.open();
  jest.spyOn(console, 'warn').mockImplementation(() => {});
  recorder.failOnStart = true;
  expect(await session.start('walk')).toBe('failed');
  expect(session.getState().phase).toBe('idle');
  expect(await repo.findUnfinished()).toBeNull();
});

test('stays paused when recording fails to resume', async () => {
  const { recorder, session } = await setup();
  await session.open();
  await session.start('walk');
  await session.pause();
  jest.spyOn(console, 'warn').mockImplementation(() => {});
  recorder.failOnStart = true;
  expect(await session.resume()).toBe('failed');
  expect(session.getState().phase).toBe('paused');
});

test('a double tap on start makes one walk', async () => {
  const { session } = await setup();
  await session.open();
  expect(await Promise.all([session.start('walk'), session.start('walk')])).toEqual([null, null]);
  expect(session.getState().phase).toBe('recording');
});

test('tells listeners about changes until they unsubscribe', async () => {
  const { session } = await setup();
  await session.open();
  const phases: string[] = [];
  const unsubscribe = session.subscribe(() => phases.push(session.getState().phase));
  await session.start('walk');
  unsubscribe();
  await session.pause();
  expect(phases).toEqual(['recording']);
});

test('new points are added without reading the whole activity again', async () => {
  const { repo, session } = await setup();
  await session.open();
  await session.start('walk');
  const get = jest.spyOn(repo, 'get');
  await session.receive([at(3, 0), at(6, 4)]);
  await session.receive([at(12, 14), at(9, 9)]);
  await session.receive([at(15, 20)]);
  expect(get).not.toHaveBeenCalled();
  const { walk, track } = session.getState();
  expect(walk).toEqual(await repo.get(walk!.id));
  expect(track).toEqual(computeTrack(walk!));
  expect(track?.distanceMeters).toBeGreaterThan(0);
});

test('remembers when readings last arrived, by the clock of the app', async () => {
  const { clock, session } = await setup();
  await session.open();
  await session.start('walk');
  expect(session.getState().heardAt).toBeNull();
  clock.now = 7000;
  await session.receive([at(3, 0)]);
  expect(session.getState().heardAt).toBe(7000);
  clock.now = 9000;
  await session.receive([at(3, 0)]);
  expect(session.getState().heardAt).toBe(9000);
});

test('a late or repeated point is sorted in', async () => {
  const { repo, session } = await setup();
  await session.open();
  await session.start('walk');
  await session.receive([at(3, 0), at(12, 14)]);
  await session.receive([at(6, 4), at(12, 14), at(15, 20)]);
  const { walk, track } = session.getState();
  expect(walk).toEqual(await repo.get(walk!.id));
  expect(walk?.segments[0].points.map((p) => p.time)).toEqual([3000, 6000, 12_000, 15_000]);
  expect(track).toEqual(computeTrack(walk!));
});

test('the track goes on after a pause and after the app was closed', async () => {
  const { clock, session, launch } = await setup();
  await session.open();
  await session.start('walk');
  await session.receive([at(3, 0), at(12, 14)]);
  clock.now = 20_000;
  await session.pause();
  expect(session.getState().track?.distanceMeters).toBeCloseTo(14, 0);
  clock.now = 30_000;
  await session.resume();
  await session.receive([at(33, 50), at(42, 64)]);
  expect(session.getState().track?.distanceMeters).toBeCloseTo(28, 0);
  const reopened = launch();
  await reopened.open();
  await reopened.receive([at(51, 78)]);
  expect(reopened.getState().track).toEqual(computeTrack(reopened.getState().walk!));
  expect(reopened.getState().track?.distanceMeters).toBeCloseTo(42, 0);
});

test('keeps points that arrive after pause but were taken before it', async () => {
  const { clock, session } = await setup();
  await session.open();
  await session.start('walk');
  clock.now = 10_000;
  await session.pause();
  await session.receive([at(8, 0), at(12, 0)]);
  expect(session.getState().walk?.segments[0].points.map((p) => p.time)).toEqual([8000]);
});

test('keeps points that arrive just after finishing', async () => {
  const { repo, clock, session } = await setup();
  await session.open();
  await session.start('walk');
  clock.now = 10_000;
  const id = await session.finish();
  await session.receive([at(9, 0)]);
  expect((await repo.get(id!))?.segments[0].points).toHaveLength(1);
});

test('discarding removes the walk', async () => {
  const { repo, recorder, session } = await setup();
  await session.open();
  await session.start('walk');
  await session.discard();
  expect(recorder.running).toBe(false);
  expect(session.getState().phase).toBe('idle');
  expect(await repo.findUnfinished()).toBeNull();
});

describe('after the app process was closed', () => {
  test('points are still saved before any screen opens', async () => {
    const { repo, session, launch } = await setup();
    await session.open();
    await session.start('walk');
    const background = launch();
    await background.receive([at(5, 0)]);
    expect((await onlyWalk(repo)).segments[0].points).toHaveLength(1);
  });

  test('carries on when hardly any time was lost', async () => {
    const { clock, session, launch } = await setup();
    await session.open();
    await session.start('walk');
    await session.receive([at(60, 0)]);
    clock.now = 2 * MINUTE;
    const recorder = new FakeRecorder();
    const reopened = launch(recorder);
    await reopened.open();
    expect(reopened.getState().phase).toBe('recording');
    expect(recorder.running).toBe(true);
  });

  test('a paused walk is still paused', async () => {
    const { session, launch } = await setup();
    await session.open();
    await session.start('walk');
    await session.pause();
    const reopened = launch();
    await reopened.open();
    expect(reopened.getState().phase).toBe('paused');
  });

  const interrupted = async () => {
    const context = await setup();
    await context.session.open();
    await context.session.start('walk');
    await context.session.receive([at(60, 0)]);
    context.clock.now = 180 * MINUTE;
    const reopened = context.launch();
    await reopened.open();
    return { ...context, reopened };
  };

  test('asks what to do when a longer stretch is missing', async () => {
    const { reopened } = await interrupted();
    expect(reopened.getState().phase).toBe('interrupted');
  });

  test('adds late points but not ones from after the return', async () => {
    const { repo, reopened } = await interrupted();
    await reopened.receive([at(70, 3), at(180 * 60 + 5, 900)]);
    expect((await onlyWalk(repo)).segments[0].points.map((p) => p.time)).toEqual([60_000, 70_000]);
  });

  test('finishing ends the walk at the last known point', async () => {
    const { repo, reopened } = await interrupted();
    const id = await reopened.finish();
    expect((await repo.get(id!))?.endedAt).toBe(60_000);
  });

  test('resuming leaves out the missing time', async () => {
    const { repo, reopened, recorder } = await interrupted();
    expect(await reopened.resume()).toBeNull();
    expect(recorder.running).toBe(true);
    expect((await onlyWalk(repo)).segments).toMatchObject([
      { startedAt: 0, endedAt: 60_000 },
      { startedAt: 180 * MINUTE, endedAt: null },
    ]);
  });

  test('opening a screen again does not disturb a running walk', async () => {
    const { clock, session } = await setup();
    await session.open();
    await session.start('walk');
    clock.now = 30 * MINUTE;
    await session.open();
    expect(session.getState().phase).toBe('recording');
  });
});
