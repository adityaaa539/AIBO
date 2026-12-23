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
const putWeek = (who: Person, owner = who, distance = 9000) =>
  who.run(
    `insert into weekly_distances (owner, week_start, distance_m) values ($1, '2026-12-21', $2)
     on conflict (owner, week_start) do update set distance_m = excluded.distance_m`,
    [owner.id, distance],
  );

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
