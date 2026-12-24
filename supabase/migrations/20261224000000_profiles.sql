-- Usernames, preferred sports, times of creation, and limits for shared data.
-- Existing rows stay as they are, and AIBO 0.6.0 keeps working. Either all of this happens or nothing.

begin;

-- Profiles

alter table public.profiles
  add column username text unique check (username ~ '^[a-z0-9_]{3,20}$'),
  add column sports text[] not null default '{}' check (
    sports <@ array['walk', 'run', 'ride', 'hike'] and cardinality(sports) <= 4
  );

-- Times of creation. Rows from before this file have none, because nobody knows it.

alter table public.profiles add column created_at timestamptz;
alter table public.profiles alter column created_at set default now();
alter table public.friendships add column created_at timestamptz;
alter table public.friendships alter column created_at set default now();
alter table public.shared_walks add column created_at timestamptz;
alter table public.shared_walks alter column created_at set default now();

-- Friends must not learn at what time of day someone shared a walk. So the app gets only the columns
-- it needs, and can neither read nor set created_at here.
revoke select, insert, update on public.profiles from authenticated;
grant select (id, display_name, username, sports),
  insert (id, display_name, username, sports),
  update (id, display_name, username, sports) on public.profiles to authenticated;
revoke select, insert on public.shared_walks from authenticated;
grant select (id, owner, walked_on, distance_m, duration_s, route),
  insert (id, owner, walked_on, distance_m, duration_s, route) on public.shared_walks to authenticated;

-- Shared walks must be possible, so that a changed app cannot break the pages of friends.
-- Runs after the checks of the table, so the route is a list and not too large.
create function private.check_shared_walk() returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  -- One day ahead, because of time zones.
  if new.walked_on not between date '2020-01-01' and (now() at time zone 'utc')::date + 1
    -- About 108 km/h. Distance is rounded to 100 m and time to a minute.
    or new.distance_m - 100 > (new.duration_s + 60) * 30
    -- Anything else than lists of points stops with an error of its own.
    or exists (
      select from jsonb_array_elements(new.route) as line, jsonb_array_elements(line) as point
      where jsonb_array_length(point) <> 2
        or jsonb_typeof(point -> 0) <> 'number' or jsonb_typeof(point -> 1) <> 'number'
        or (point ->> 0)::float8 not between -180 and 180
        or (point ->> 1)::float8 not between -90 and 90
    )
  then
    raise exception 'walk not valid';
  end if;
  -- The size in storage. Usual walks need a few kB.
  if (select sum(pg_column_size(route)) from public.shared_walks where owner = new.owner) > 10000000 then
    raise exception 'too many shared walks';
  end if;
  return null;
end
$$;
create trigger check_shared_walk after insert on public.shared_walks
  for each row execute function private.check_shared_walk();

-- The leaderboard only shows the current week. This also keeps anyone from filling the table.
create function private.check_week() returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  if new.week_start not between (now() at time zone 'utc')::date - 14 and (now() at time zone 'utc')::date + 1 then
    raise exception 'week not valid';
  end if;
  return new;
end
$$;
create trigger check_week before insert or update on public.weekly_distances
  for each row execute function private.check_week();

-- Blocking shows the name of the blocked person. So it only works for a friend, not for any id.
create or replace function public.block_person(person uuid) returns void
language plpgsql security definer set search_path = ''
as $$
declare
  me constant uuid := auth.uid();
begin
  if not private.is_friend(person) then
    raise exception 'not a friend';
  end if;
  insert into public.blocks values (me, person) on conflict do nothing;
  delete from public.friendships where person_a = least(me, person) and person_b = greatest(me, person);
end
$$;

revoke all on function private.check_shared_walk(), private.check_week() from public;

commit;
