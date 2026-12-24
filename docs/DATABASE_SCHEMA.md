# Database design

**The first table and phases 1 and 2 describe what exists. Phases 3 and later are a proposal and have not been applied.** Each change
becomes its own migration file with tests, which the owner runs in Supabase.

## Today

| Where | Tables |
| --- | --- |
| Phone (SQLite, version 5) | `walks` (with `sport` since 0.8.0, `name`, `notes` and `unsaved_since` since 0.9.0), `segments` (stretches between pauses), `points` (time, place, accuracy, and since 0.6.0 altitude, its accuracy, speed), `hidden_places` |
| Supabase (Postgres) | `profiles`, `invites`, `friendships`, `blocks`, `shared_walks`, `weekly_distances` |

## Principles

- **Raw GPS points stay on the phone.** The server gets a simplified route without start and end. This protects homes
  and keeps the free 500 MB from filling up: an hour of raw points has 1,200 rows, a preview is one short text.
- **Lists never load routes.** They get a small preview; the full shared route loads with the activity page.
- Every table has row level security: closed unless a rule opens it.
- Deleting an account deletes everything that belongs to it.

## Phone, next versions

| Phase | Change |
| --- | --- |
| 3 | Name and notes: done in 0.9.0. Open for 0.10.0: photos, and a table `outbox` for what still has to be sent |
| 5 | `goals`, `achievements` |

Table names stay. Renaming `walks` would bring risk and no benefit.

## Server, by phase

### Phase 1: profiles

Online since 2026-12-24 (`20261224000000_profiles.sql`).

| Table | Added |
| --- | --- |
| `profiles` | `username` (unique, small letters, may be empty), `sports` (list), `created_at` |
| `shared_walks`, `friendships` | `created_at`. For walks the app cannot read it, because it would show the time of day. |
| `shared_walks`, `weekly_distances` | Checks against impossible values (T7) |

### Phase 2: sports

Online since 2026-12-24 (`20261224120000_sports.sql`).

| Table | Added |
| --- | --- |
| `shared_walks` | `sport`: walk, run, ride or hike. Existing rows, and what 0.7.0 shares, are walks. |

### Phase 3: activities and pictures

| Table | Main columns | Notes |
| --- | --- | --- |
| `shared_walks` | add `name`, `notes`, `elevation_m`, `preview` (short encoded line), `visibility` | Existing rows keep today's meaning: friends |
| `activity_photos` | `id`, `activity`, `owner`, `path`, `position` | Files in a private storage bucket, location data removed on the phone |

### Phase 4: social

| Table | Main columns | Index |
| --- | --- | --- |
| `follows` | `follower`, `followed`, `status` (asked, accepted) | by `followed` |
| `kudos` | `activity`, `person`, `created_at` | primary key on both, so one each |
| `comments` | `id`, `activity`, `author`, `body` (1 to 500 characters), `created_at` | by `activity, created_at` |
| `notifications` | `id`, `recipient`, `kind`, `actor`, `activity`, `read_at`, `created_at` | by `recipient, created_at` |
| `reports` | `id`, `reporter`, `activity` or `comment`, `reason`, `created_at` | only the owner of AIBO reads it |

The feed reads activities of accepted follows by `(walked_on, id)`, 20 at a time, starting after the last one seen. Not by
`created_at`: that would give away the time of day, and it is empty for older rows.
Page numbers would skip or repeat entries when something new arrives.

### Phase 5: goals and challenges

| Table | Main columns | Notes |
| --- | --- | --- |
| `routes` | `id`, `owner`, `name`, `distance_m`, `line`, `visibility` | PostGIS line and spatial index only when "nearby" is built |
| `challenges` | `id`, `creator`, `goal_kind`, `goal_value`, `starts_on`, `ends_on`, `visibility` | |
| `challenge_members` | `challenge`, `person`, `progress`, `updated_at` | Progress is calculated by the database from shared activities |

### Later

| Table | Waits for |
| --- | --- |
| `segments`, `segment_efforts` | Legal advice |
| `subscriptions` | Decision about selling AIBO |

## Entities from the prompt that get no table of their own

- **GPS points, fitness goals, achievements, body measurements:** on the phone.
- **Activity statistics:** calculated from the points, so better rules also improve old activities.
- **Privacy settings:** columns next to what they protect, so a rule can check them directly.
