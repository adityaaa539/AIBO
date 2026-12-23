-- Accounts, friends, shared walks and weekly distances.
-- Everything is closed unless a grant and a policy below open it.

create schema private;

create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  display_name text not null check (
    display_name = btrim(display_name)
    and char_length(display_name) between 1 and 30
    and display_name !~ '[[:cntrl:]]'
  )
);

-- One open invite for each person. A code works once, for a week.
create table public.invites (
  owner uuid primary key references public.profiles (id) on delete cascade,
  code text not null unique,
  expires_at timestamptz not null default now() + interval '7 days'
);

-- One row for each pair, the smaller id first.
create table public.friendships (
  person_a uuid not null references public.profiles (id) on delete cascade,
  person_b uuid not null references public.profiles (id) on delete cascade,
  primary key (person_a, person_b),
  check (person_a < person_b)
);
create index on public.friendships (person_b);

create table public.blocks (
  blocker uuid not null references public.profiles (id) on delete cascade,
  blocked uuid not null references public.profiles (id) on delete cascade,
  primary key (blocker, blocked),
  check (blocker <> blocked)
);
create index on public.blocks (blocked);

-- Only what friends may see. The phone cuts off start and end before sending the route.
-- There is a date but no time of day.
create table public.shared_walks (
  id uuid primary key,
  owner uuid not null references public.profiles (id) on delete cascade,
  walked_on date not null,
  distance_m integer not null check (distance_m between 0 and 300000),
  duration_s integer not null check (duration_s between 0 and 172800),
  -- Lines of [longitude, latitude].
  route jsonb not null check (jsonb_typeof(route) = 'array' and octet_length(route::text) <= 300000)
);
create index on public.shared_walks (owner, walked_on desc);

-- A person is on the leaderboard only while they have rows here.
create table public.weekly_distances (
  owner uuid not null references public.profiles (id) on delete cascade,
  week_start date not null check (extract(isodow from week_start) = 1),
  distance_m integer not null check (distance_m between 0 and 1000000),
  primary key (owner, week_start)
);

-- Helpers. They read tables past the policies, so they only answer about the person who asks.

create function private.is_friend(other uuid) returns boolean
language sql stable security definer set search_path = ''
as $$
  select exists (
    select 1 from public.friendships
    where person_a = least(other, (select auth.uid()))
      and person_b = greatest(other, (select auth.uid()))
  )
$$;

create function private.limit_shared_walks() returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  if (select count(*) from public.shared_walks where owner = new.owner) >= 500 then
    raise exception 'too many shared walks';
  end if;
  return new;
end
$$;
create trigger limit_shared_walks before insert on public.shared_walks
  for each row execute function private.limit_shared_walks();

-- Actions the app can call.

create function public.create_invite() returns text
language plpgsql security definer set search_path = ''
as $$
declare
  letters constant text := 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  random constant bytea := uuid_send(gen_random_uuid());
  new_code text;
begin
  -- Bytes 6 and 8 of a UUID are not fully random.
  select string_agg(substr(letters, (get_byte(random, i) & 31) + 1, 1), '' order by i)
    into new_code from unnest(array[0, 1, 2, 3, 4, 5, 9, 10, 11, 12]) as i;
  insert into public.invites (owner, code) values (auth.uid(), new_code)
    on conflict (owner) do update set code = excluded.code, expires_at = excluded.expires_at;
  return new_code;
end
$$;

-- Every refusal reads the same, so nobody learns that they are blocked.
create function public.accept_invite(invite_code text) returns void
language plpgsql security definer set search_path = ''
as $$
declare
  me constant uuid := auth.uid();
  friend uuid;
begin
  delete from public.invites i
    where i.code = upper(btrim(invite_code)) and i.expires_at > now() and i.owner <> me
      and not exists (
        select 1 from public.blocks b
        where (b.blocker, b.blocked) in ((i.owner, me), (me, i.owner))
      )
    returning i.owner into friend;
  if friend is null then
    raise exception 'invite not valid';
  end if;
  insert into public.friendships values (least(me, friend), greatest(me, friend)) on conflict do nothing;
end
$$;

create function public.block_person(person uuid) returns void
language plpgsql security definer set search_path = ''
as $$
declare
  me constant uuid := auth.uid();
begin
  insert into public.blocks values (me, person) on conflict do nothing;
  delete from public.friendships where person_a = least(me, person) and person_b = greatest(me, person);
end
$$;

-- Everything else of this person goes with it.
create function public.delete_account() returns void
language sql security definer set search_path = ''
as $$
  delete from auth.users where id = (select auth.uid())
$$;

-- Who may do what.

revoke all on all tables in schema public from anon, authenticated, service_role;
revoke all on all functions in schema public from public, anon, authenticated, service_role;
revoke all on all functions in schema private from public;

grant usage on schema private to authenticated;
grant execute on function private.is_friend(uuid) to authenticated;
grant execute on function public.create_invite(), public.accept_invite(text),
  public.block_person(uuid), public.delete_account() to authenticated;

grant select, insert, update on public.profiles to authenticated;
grant select, delete on public.invites, public.friendships, public.blocks to authenticated;
grant select, insert, delete on public.shared_walks to authenticated;
grant select, insert, update, delete on public.weekly_distances to authenticated;

alter table public.profiles enable row level security;
alter table public.invites enable row level security;
alter table public.friendships enable row level security;
alter table public.blocks enable row level security;
alter table public.shared_walks enable row level security;
alter table public.weekly_distances enable row level security;

create policy "read own, friends and people I blocked" on public.profiles for select to authenticated
  using (
    id = (select auth.uid())
    or private.is_friend(id)
    or id in (select blocked from public.blocks where blocker = (select auth.uid()))
  );
create policy "create own" on public.profiles for insert to authenticated
  with check (id = (select auth.uid()));
create policy "change own" on public.profiles for update to authenticated
  using (id = (select auth.uid())) with check (id = (select auth.uid()));

create policy "own only" on public.invites for all to authenticated
  using (owner = (select auth.uid()));

create policy "own only" on public.friendships for all to authenticated
  using ((select auth.uid()) in (person_a, person_b));

create policy "own only" on public.blocks for all to authenticated
  using (blocker = (select auth.uid()));

create policy "own" on public.shared_walks for all to authenticated
  using (owner = (select auth.uid())) with check (owner = (select auth.uid()));
create policy "friends read" on public.shared_walks for select to authenticated
  using (private.is_friend(owner));

create policy "own" on public.weekly_distances for all to authenticated
  using (owner = (select auth.uid())) with check (owner = (select auth.uid()));
create policy "friends read" on public.weekly_distances for select to authenticated
  using (private.is_friend(owner));
