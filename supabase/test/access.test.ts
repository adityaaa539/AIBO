import { beforeAll, describe, expect, test } from 'vitest';

import { createDatabase } from './database.js';

const TABLES = ['profiles', 'invites', 'friendships', 'blocks', 'shared_walks', 'weekly_distances'];
const FUNCTIONS = ['create_invite()', "accept_invite('x')", 'block_person(gen_random_uuid())', 'delete_account()'];

let world: Awaited<ReturnType<typeof createDatabase>>;
type Person = Awaited<ReturnType<typeof world.person>>;
beforeAll(async () => {
  world = await createDatabase();
});

const names = async (viewer: Person) =>
  (await viewer.run<{ display_name: string }>('select display_name from profiles order by 1')).rows.map(
    (row) => row.display_name,
  );
const rowsSeen = async (viewer: Person, table: string, owner: Person) =>
  (await viewer.run(`select 1 from ${table} where owner = $1`, [owner.id])).rows.length;
/** Written the way the app's requests arrive: every sent column is also updated. */
const putWeek = (who: Person, owner = who, distance = 9000, weeksAgo = 0) =>
  who.run(
    `insert into weekly_distances (owner, week_start, distance_m)
     values ($1, date_trunc('week', now())::date - 7 * $3::int, $2)
     on conflict (owner, week_start) do update
     set owner = excluded.owner, week_start = excluded.week_start, distance_m = excluded.distance_m`,
    [owner.id, distance, weeksAgo],
  );
const dayFromNow = (days: number) => new Date(Date.now() + days * 86_400_000).toISOString().slice(0, 10);

describe('without signing in', () => {
  test.each(TABLES)('%s cannot be read or changed', async (table) => {
    const nobody = world.as(null);
    await expect(nobody(`select * from ${table}`)).rejects.toThrow(/permission denied/);
    await expect(nobody(`delete from ${table}`)).rejects.toThrow(/permission denied/);
  });

  test.each(FUNCTIONS)('%s cannot be called', async (call) => {
    await expect(world.as(null)(`select ${call}`)).rejects.toThrow(/permission denied/);
  });
});

test('every table has row level security', async () => {
  const { rows } = await world.db.query<{ relname: string }>(
    `select relname from pg_class where relnamespace = 'public'::regnamespace and relkind = 'r' and relrowsecurity order by 1`,
  );
  expect(rows.map((row) => row.relname)).toEqual([...TABLES].sort());
});

describe('strangers', () => {
  test('see no name, walk, weekly distance, invite or friendship', async () => {
    const [asha, ben, eve] = [await world.person('Asha'), await world.person('Ben'), await world.person('Eve')];
    await world.befriend(asha, ben);
    await world.share(asha);
    await putWeek(asha);
    await world.invite(asha);
    expect(await names(eve)).toEqual(['Eve']);
    for (const table of ['shared_walks', 'weekly_distances', 'invites']) {
      expect(await rowsSeen(eve, table, asha)).toBe(0);
      expect(await rowsSeen(asha, table, asha)).toBe(1);
    }
    expect((await eve.run('select * from friendships')).rows).toEqual([]);
  });

  test('cannot write in the name of someone else', async () => {
    const [asha, eve] = [await world.person('Asha2'), await world.person('Eve2')];
    await world.share(asha);
    await expect(world.share({ ...eve, id: asha.id })).rejects.toThrow(/row-level security/);
    await expect(putWeek(eve, asha)).rejects.toThrow(/row-level security/);
    await eve.run(`update profiles set display_name = 'Hacked' where id = $1`, [asha.id]);
    await eve.run('delete from shared_walks');
    expect(await names(asha)).toEqual(['Asha2']);
    expect(await rowsSeen(asha, 'shared_walks', asha)).toBe(1);
  });

  test('cannot make themselves a friend', async () => {
    const [asha, eve] = [await world.person('Asha3'), await world.person('Eve3')];
    const [a, b] = [asha.id, eve.id].sort();
    await expect(eve.run('insert into friendships values ($1, $2)', [a, b])).rejects.toThrow(/permission denied/);
    await expect(eve.run(`select accept_invite('AAAAAAAAAA')`)).rejects.toThrow(/invite not valid/);
  });
});

describe('friends', () => {
  test('see name, shared walks and weekly distance, but not invites', async () => {
    const [asha, ben] = [await world.person('Asha4'), await world.person('Ben4')];
    await world.befriend(asha, ben);
    await world.share(asha);
    await putWeek(asha);
    await world.invite(asha);
    expect(await names(ben)).toEqual(['Asha4', 'Ben4']);
    expect(await names(asha)).toEqual(['Asha4', 'Ben4']);
    expect(await rowsSeen(ben, 'shared_walks', asha)).toBe(1);
    expect(await rowsSeen(ben, 'weekly_distances', asha)).toBe(1);
    expect(await rowsSeen(ben, 'invites', asha)).toBe(0);
  });

  test('do not see the friends of a friend', async () => {
    const [asha, ben, cleo] = [await world.person('Asha5'), await world.person('Ben5'), await world.person('Cleo5')];
    await world.befriend(asha, ben);
    await world.befriend(ben, cleo);
    await world.share(asha);
    expect(await names(cleo)).toEqual(['Ben5', 'Cleo5']);
    expect(await rowsSeen(cleo, 'shared_walks', asha)).toBe(0);
    expect((await cleo.run('select * from friendships')).rows).toHaveLength(1);
  });

  test('see nothing more once either side ends it', async () => {
    const [asha, ben] = [await world.person('Asha6'), await world.person('Ben6')];
    await world.befriend(asha, ben);
    await world.share(asha);
    await world.share(ben);
    await ben.run('delete from friendships');
    expect(await names(asha)).toEqual(['Asha6']);
    expect(await names(ben)).toEqual(['Ben6']);
    expect(await rowsSeen(asha, 'shared_walks', ben)).toBe(0);
    expect(await rowsSeen(ben, 'shared_walks', asha)).toBe(0);
  });
});

describe('invites', () => {
  test('work once', async () => {
    const [asha, ben, eve] = [await world.person('Asha7'), await world.person('Ben7'), await world.person('Eve7')];
    const code = await world.invite(asha);
    await ben.run('select accept_invite($1)', [` ${code.toLowerCase()} `]);
    await expect(eve.run('select accept_invite($1)', [code])).rejects.toThrow(/invite not valid/);
  });

  test('end after a week, and do not work for oneself', async () => {
    const [asha, ben] = [await world.person('Asha8'), await world.person('Ben8')];
    const code = await world.invite(asha);
    await expect(asha.run('select accept_invite($1)', [code])).rejects.toThrow(/invite not valid/);
    await world.db.query(`update invites set expires_at = now() - interval '1 second' where code = $1`, [code]);
    await expect(ben.run('select accept_invite($1)', [code])).rejects.toThrow(/invite not valid/);
  });

  test('a new code replaces the old one', async () => {
    const [asha, ben] = [await world.person('Asha9'), await world.person('Ben9')];
    const old = await world.invite(asha);
    const code = await world.invite(asha);
    expect(code).toMatch(/^[A-Z2-9]{10}$/);
    expect(code).not.toBe(old);
    await expect(ben.run('select accept_invite($1)', [old])).rejects.toThrow(/invite not valid/);
  });
});

test('blocking ends the friendship and stops new invites both ways, until unblocked', async () => {
  const [asha, eve] = [await world.person('Asha10'), await world.person('Eve10')];
  await world.befriend(asha, eve);
  await world.share(asha);
  await asha.run('select block_person($1)', [eve.id]);
  expect(await names(eve)).toEqual(['Eve10']);
  expect(await rowsSeen(eve, 'shared_walks', asha)).toBe(0);
  // Asha still sees the name, to be able to unblock.
  expect(await names(asha)).toEqual(['Asha10', 'Eve10']);
  expect((await eve.run('select * from blocks')).rows).toEqual([]);
  await expect(world.befriend(asha, eve)).rejects.toThrow(/invite not valid/);
  await expect(world.befriend(eve, asha)).rejects.toThrow(/invite not valid/);
  await eve.run('delete from blocks');
  await expect(world.befriend(eve, asha)).rejects.toThrow(/invite not valid/);
  await asha.run('delete from blocks');
  await world.befriend(eve, asha);
  expect(await names(eve)).toEqual(['Asha10', 'Eve10']);
});

test('deleting the account removes everything of this person and nothing else', async () => {
  const [asha, ben] = [await world.person('Asha11'), await world.person('Ben11')];
  await world.befriend(asha, ben);
  await world.share(asha);
  await world.share(ben);
  await putWeek(asha);
  await world.invite(asha);
  await asha.run('select delete_account()');
  const left = await world.db.query(
    `select 1 from auth.users where id = $1 union all select 1 from profiles where id = $1
     union all select 1 from invites where owner = $1 union all select 1 from shared_walks where owner = $1
     union all select 1 from weekly_distances where owner = $1
     union all select 1 from friendships where $1 in (person_a, person_b)`,
    [asha.id],
  );
  expect(left.rows).toEqual([]);
  expect(await names(ben)).toEqual(['Ben11']);
  expect(await rowsSeen(ben, 'shared_walks', ben)).toBe(1);
});

describe('limits', () => {
  test('names are 1 to 30 characters on one line', async () => {
    const asha = await world.person('Asha12');
    for (const name of ['', '   ', 'x'.repeat(31), 'two\nlines', ' padded ']) {
      await expect(asha.run('update profiles set display_name = $1', [name])).rejects.toThrow(/check constraint/);
    }
    await asha.run('update profiles set display_name = $1', ['Åsa 🚶']);
    expect(await names(asha)).toEqual(['Åsa 🚶']);
  });

  test('routes are lists only, and not huge', async () => {
    const asha = await world.person('Asha13');
    await expect(world.share(asha, { home: true })).rejects.toThrow(/check constraint/);
    await expect(world.share(asha, [Array(30_000).fill([13.12345, 52.12345])])).rejects.toThrow(/check constraint/);
    await world.share(asha, []);
  });

  test('distances must be possible', async () => {
    const asha = await world.person('Asha14');
    await expect(putWeek(asha, asha, -1)).rejects.toThrow(/check constraint/);
    await expect(putWeek(asha, asha, 2_000_000)).rejects.toThrow(/check constraint/);
    await putWeek(asha, asha, 100);
    await putWeek(asha, asha, 250);
    expect((await asha.run('select distance_m from weekly_distances')).rows).toEqual([{ distance_m: 250 }]);
  });

  test('one person can share up to 500 walks', async () => {
    const asha = await world.person('Asha15');
    await world.db.query(
      `insert into shared_walks (id, owner, walked_on, distance_m, duration_s, route)
       select gen_random_uuid(), $1, '2026-01-01', 1, 1, '[]' from generate_series(1, 500)`,
      [asha.id],
    );
    await expect(world.share(asha)).rejects.toThrow(/too many shared walks/);
  });
});

describe('profiles', () => {
  const setUsername = (who: Person, username: string | null) =>
    who.run('update profiles set username = $1 where id = $2', [username, who.id]);

  test('the name can be saved the way version 0.6.0 does it, and keeps the rest', async () => {
    const asha = await world.person('Asha16');
    await asha.run(`update profiles set username = 'asha_16', sports = '{walk,hike}'`);
    await asha.run(
      `insert into profiles (id, display_name) values ($1, 'New name')
       on conflict (id) do update set id = excluded.id, display_name = excluded.display_name`,
      [asha.id],
    );
    expect((await asha.run('select display_name, username, sports from profiles')).rows).toEqual([
      { display_name: 'New name', username: 'asha_16', sports: ['walk', 'hike'] },
    ]);
  });

  test('usernames are 3 to 20 small letters, digits or underscores', async () => {
    const asha = await world.person('Asha17');
    for (const username of ['', 'ab', 'x'.repeat(21), 'Asha', 'as ha', 'asha!', 'åsa', 'asha\n']) {
      await expect(setUsername(asha, username)).rejects.toThrow(/check constraint/);
    }
    for (const username of ['abc', 'x'.repeat(20), '17_asha', null, null]) await setUsername(asha, username);
  });

  test('a username belongs to one person', async () => {
    const [asha, eve] = [await world.person('Asha18'), await world.person('Eve18')];
    await setUsername(asha, 'asha18');
    await expect(setUsername(eve, 'asha18')).rejects.toThrow(/unique constraint/);
    await setUsername(asha, null);
    await setUsername(eve, 'asha18');
  });

  test('friends see username and sports, strangers do not', async () => {
    const [asha, ben, eve] = [await world.person('Asha19'), await world.person('Ben19'), await world.person('Eve19')];
    await world.befriend(asha, ben);
    await asha.run(`update profiles set username = 'asha19', sports = '{ride}' where id = $1`, [asha.id]);
    const look = async (who: Person) =>
      (await who.run('select username, sports from profiles where id = $1', [asha.id])).rows;
    expect(await look(ben)).toEqual([{ username: 'asha19', sports: ['ride'] }]);
    expect(await look(eve)).toEqual([]);
  });

  test('only a few known sports', async () => {
    const asha = await world.person('Asha20');
    for (const sports of ['{golf}', '{walk,run,ride,hike,walk}', '{NULL}']) {
      await expect(asha.run('update profiles set sports = $1::text[]', [sports])).rejects.toThrow(/check constraint/);
    }
    await asha.run(`update profiles set sports = '{walk,run,ride,hike}'`);
    await asha.run(`update profiles set sports = '{}'`);
  });
});

describe('times', () => {
  test('are kept, but nobody can read when a walk was shared or an account made', async () => {
    const [asha, ben] = [await world.person('Asha21'), await world.person('Ben21')];
    await world.befriend(asha, ben);
    await world.share(asha);
    for (const [table, owner] of [['shared_walks', 'owner'], ['profiles', 'id']]) {
      const { rows } = await world.db.query(`select 1 from ${table} where ${owner} = $1 and created_at is not null`, [asha.id]);
      expect(rows).toHaveLength(1);
      for (const viewer of [asha, ben]) {
        await expect(viewer.run(`select created_at from ${table}`)).rejects.toThrow(/permission denied/);
        await expect(viewer.run(`select * from ${table}`)).rejects.toThrow(/permission denied/);
        await expect(viewer.run(`select 1 from ${table} order by created_at`)).rejects.toThrow(/permission denied/);
      }
    }
  });

  test('cannot be made up', async () => {
    const asha = await world.person('Asha22');
    await expect(asha.run(`update profiles set created_at = '2020-01-01'`)).rejects.toThrow(/permission denied/);
    await expect(
      asha.run(
        `insert into shared_walks (id, owner, walked_on, distance_m, duration_s, route, created_at)
         values (gen_random_uuid(), $1, '2026-12-20', 1, 1, '[]', '2020-01-01')`,
        [asha.id],
      ),
    ).rejects.toThrow(/permission denied/);
  });
});

describe('impossible data', () => {
  test('walks from the future or long ago are refused', async () => {
    const asha = await world.person('Asha23');
    for (const walkedOn of ['2999-01-01', dayFromNow(3), '1999-12-31']) {
      await expect(world.share(asha, [], { walkedOn })).rejects.toThrow(/walk not valid/);
    }
    // It can already be tomorrow where the person is.
    for (const walkedOn of [dayFromNow(1), dayFromNow(0), '2020-01-01']) await world.share(asha, [], { walkedOn });
  });

  test('impossible speeds are refused, very short walks and fast rides are not', async () => {
    const asha = await world.person('Asha24');
    await expect(world.share(asha, [], { distance: 300_000, duration: 1 })).rejects.toThrow(/walk not valid/);
    await expect(world.share(asha, [], { distance: 100_000, duration: 1800 })).rejects.toThrow(/walk not valid/);
    // Distance is rounded to 100 m and time to a minute.
    await world.share(asha, [], { distance: 100, duration: 0 });
    await world.share(asha, [], { distance: 40_000, duration: 3600 });
  });

  test.each([
    ['a line that is no list', [{ a: 1 }]],
    ['a point that is no list', [[1, 2]]],
    ['a point with one number', [[[13.1]]]],
    ['a point with three numbers', [[[13.1, 52.1, 30]]]],
    ['text instead of numbers', [[['13.1', '52.1']]]],
    ['missing numbers', [[[null, 52.1]]]],
    ['a place outside the world', [[[13.1, 91]]]],
  ])('routes with %s are refused', async (_, route) => {
    const asha = await world.person('Asha25');
    await expect(world.share(asha, route)).rejects.toThrow();
    await world.share(asha, [[], [[-180, -90], [180, 90]]]);
  });

  test('one person can fill about 10 MB, not the whole database', async () => {
    const asha = await world.person('Asha26');
    /** Rows of about 217 kB that cannot be compressed, written without the checks. */
    const fill = (rows: number) =>
      world.db.exec(`
        set session_replication_role = replica;
        insert into shared_walks (id, owner, walked_on, distance_m, duration_s, route)
          select gen_random_uuid(), '${asha.id}', '2026-01-01', 1, 1,
            (select jsonb_agg(md5(random()::text || walk || i)) from generate_series(1, 7000) as i)
          from generate_series(1, ${rows}) as walk;
        reset session_replication_role;`);
    await fill(30);
    await world.share(asha);
    await fill(20);
    await expect(world.share(asha)).rejects.toThrow(/too many shared walks/);
    // Removing some makes room again.
    await asha.run(`delete from shared_walks where id in (select id from shared_walks limit 20)`);
    await world.share(asha);
  });

  test('only weeks around now can be on the leaderboard', async () => {
    const asha = await world.person('Asha27');
    await putWeek(asha, asha, 1, 0);
    await putWeek(asha, asha, 1, 1);
    await expect(putWeek(asha, asha, 1, 3)).rejects.toThrow(/week not valid/);
    await expect(putWeek(asha, asha, 1, -2)).rejects.toThrow(/week not valid/);
  });
});

test('blocking a stranger by id does not reveal the name', async () => {
  const [asha, eve] = [await world.person('Asha28'), await world.person('Eve28')];
  await expect(eve.run('select block_person($1)', [asha.id])).rejects.toThrow(/not a friend/);
  expect(await names(eve)).toEqual(['Eve28']);
});

test('the migration for profiles keeps everything that was online, even odd rows', async () => {
  const id = '00000000-0000-4000-9000-000000000001';
  const old = await createDatabase('20261224000000_profiles.sql', async (db) => {
    await db.query(`insert into auth.users values ($1, 'old@example.com')`, [id]);
    await db.query(`insert into profiles (id, display_name) values ($1, 'Old')`, [id]);
    await db.query(
      `insert into shared_walks (id, owner, walked_on, distance_m, duration_s, route)
       values ($1, $1, '2999-01-01', 300000, 1, '[{"a": 1}]')`,
      [id],
    );
    await db.query(`insert into weekly_distances values ($1, '2020-01-06', 5)`, [id]);
  });
  const me = old.as(id);
  expect((await me('select display_name, username, sports from profiles')).rows).toEqual([
    { display_name: 'Old', username: null, sports: [] },
  ]);
  expect((await me('select id from shared_walks')).rows).toHaveLength(1);
  expect((await me('select * from weekly_distances')).rows).toHaveLength(1);
  // Nobody knows when these were made, so nothing is claimed.
  expect((await old.db.query('select created_at from profiles')).rows).toEqual([{ created_at: null }]);
});

describe('sports of shared activities', () => {
  const shareAs = (from: Person, sport: string) =>
    from.run(
      `insert into shared_walks (id, owner, walked_on, distance_m, duration_s, route, sport)
       values (gen_random_uuid(), $1, '2026-12-20', 2500, 1800, '[]', $2)`,
      [from.id, sport],
    );

  test('friends see the sport, strangers see nothing', async () => {
    const [asha, ben, eve] = [await world.person('Asha29'), await world.person('Ben29'), await world.person('Eve29')];
    await world.befriend(asha, ben);
    for (const sport of ['walk', 'run', 'ride', 'hike']) await shareAs(asha, sport);
    const seen = async (viewer: Person) => (await viewer.run('select sport from shared_walks order by sport')).rows;
    expect(await seen(ben)).toEqual([{ sport: 'hike' }, { sport: 'ride' }, { sport: 'run' }, { sport: 'walk' }]);
    expect(await seen(eve)).toEqual([]);
  });

  test('only known sports, and nobody can change one afterwards', async () => {
    const asha = await world.person('Asha30');
    await expect(shareAs(asha, 'teleport')).rejects.toThrow(/check constraint/);
    await shareAs(asha, 'ride');
    await expect(asha.run(`update shared_walks set sport = 'walk'`)).rejects.toThrow(/permission denied/);
  });

  test('version 0.7.0 of the app still shares walks', async () => {
    const asha = await world.person('Asha31');
    await world.share(asha);
    expect((await asha.run('select sport from shared_walks')).rows).toEqual([{ sport: 'walk' }]);
  });

  test('what was online before is a walk', async () => {
    const id = '00000000-0000-4000-9000-000000000002';
    const old = await createDatabase('20261224120000_sports.sql', async (db) => {
      await db.query(`insert into auth.users values ($1, 'old@example.com')`, [id]);
      await db.query(`insert into profiles (id, display_name) values ($1, 'Old')`, [id]);
      await db.query(
        `insert into shared_walks (id, owner, walked_on, distance_m, duration_s, route)
         values ($1, $1, '2026-12-20', 2500, 1800, '[]')`,
        [id],
      );
    });
    expect((await old.as(id)('select id, sport, distance_m from shared_walks')).rows).toEqual([
      { id, sport: 'walk', distance_m: 2500 },
    ]);
  });
});
