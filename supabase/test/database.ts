import { readdirSync, readFileSync } from 'node:fs';

import { PGlite } from '@electric-sql/pglite';

/** The parts of a new Supabase project that the migrations rely on, with its generous default grants. */
const SUPABASE = `
  create role anon nologin;
  create role authenticated nologin;
  create role service_role nologin bypassrls;
  grant usage on schema public to anon, authenticated, service_role;
  alter default privileges in schema public grant all on tables to anon, authenticated, service_role;
  alter default privileges in schema public grant all on functions to anon, authenticated, service_role;
  create schema auth;
  grant usage on schema auth to anon, authenticated, service_role;
  create table auth.users (id uuid primary key, email text);
  create function auth.uid() returns uuid language sql stable
    as $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
`;

const MIGRATIONS = new URL('../migrations/', import.meta.url);

/** `beforeLast` runs just before the newest migration, to fill the database the way it is online. */
export async function createDatabase(beforeLast?: (db: PGlite) => Promise<void>) {
  const db = new PGlite();
  await db.exec(SUPABASE);
  const files = readdirSync(MIGRATIONS).sort();
  for (const file of files) {
    if (file === files.at(-1)) await beforeLast?.(db);
    await db.exec(readFileSync(new URL(file, MIGRATIONS), 'utf8'));
  }
  let count = 0;

  /** Runs one statement the way Supabase does for a signed-in user, or for nobody. */
  const as = (id: string | null) => async <T = Record<string, unknown>>(sql: string, params: unknown[] = []) =>
    db.transaction(async (tx) => {
      await tx.query(`select set_config('request.jwt.claim.sub', $1, true)`, [id ?? '']);
      await tx.exec(`set local role ${id ? 'authenticated' : 'anon'}`);
      const { rows, affectedRows } = await tx.query<T>(sql, params);
      return { rows, affectedRows };
    });

  const person = async (name: string) => {
    const id = `00000000-0000-4000-8000-${String(++count).padStart(12, '0')}`;
    await db.query('insert into auth.users values ($1, $2)', [id, `${name}@example.com`]);
    const run = as(id);
    await run('insert into profiles (id, display_name) values ($1, $2)', [id, name]);
    return { id, run };
  };
  type Person = Awaited<ReturnType<typeof person>>;

  const invite = async (from: Person) =>
    (await from.run<{ code: string }>('select create_invite() as code')).rows[0].code;
  const befriend = async (a: Person, b: Person) => {
    await b.run('select accept_invite($1)', [await invite(a)]);
  };
  const share = (
    from: Person,
    route: unknown = [[[13.1, 52.1], [13.2, 52.2]]],
    { walkedOn = '2026-12-20', distance = 2500, duration = 1800 } = {},
  ) =>
    from.run(
      `insert into shared_walks (id, owner, walked_on, distance_m, duration_s, route)
       values (gen_random_uuid(), $1, $3, $4, $5, $2)`,
      [from.id, JSON.stringify(route), walkedOn, distance, duration],
    );

  return { db, as, person, invite, befriend, share };
}
