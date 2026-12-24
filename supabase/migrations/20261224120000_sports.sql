-- The sport of a shared activity, for AIBO 0.8.0.
-- What is online already are walks. AIBO 0.7.0 keeps working: it only shares walks and sends no sport.

begin;

alter table public.shared_walks
  add column sport text not null default 'walk' check (sport in ('walk', 'run', 'ride', 'hike'));

grant select (sport), insert (sport) on public.shared_walks to authenticated;

commit;
