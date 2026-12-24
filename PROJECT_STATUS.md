# Project status

Last checked against the code: **2026-12-24**, version **0.7.0** (version code 9). Where AIBO is going:
[PROJECT_VISION.md](docs/PROJECT_VISION.md). The database online matches
this version. 0.6.0 works with it too.

Read this file before changing anything, and update it in the same commit as the change. How to build and
run is in [README.md](README.md). Why things are the way they are is in [docs/](docs/).

## Rules for changes

AIBO is an ongoing product, not a blank project.

1. Before building a feature, check here and in the code whether it already exists, and understand how it works.
2. Reuse what works. Improve what is incomplete. Refactor only for a technical reason that can be named.
3. Do not give up working functions for a nicer architecture. Replace something only when the replacement
   has been tested.
4. Write a failing test first. Before each commit all checks below must pass.
5. A new stage starts with a short plan in `docs/` and the owner's approval. So does anything new that goes online.
6. Never commit keys, passwords or the signing key. The repository is public.
7. Never call a route "safe", never show a made-up step number, and show missing data as unknown.

GitHub runs the same checks after every push (`.github/workflows/checks.yml`).

| Checks | Command | Last result |
| --- | --- | --- |
| App | `npm test`, `npm run typecheck`, `npm run lint` | 280 tests pass, no errors |
| Loop server | in `server`: `npm test`, `npm run typecheck` | 37 tests pass, no errors |
| Database rules | in `supabase`: `npm test`, `npm run typecheck` | 46 tests pass, no errors |

## Completed features

"Tested" means automated tests. The last column says what a person has confirmed on a real phone.

| Feature | Where | On a phone |
| --- | --- | --- |
| Record, pause, resume and finish a walk, also with the screen off | `src/recording` | Not yet outdoors |
| Pick up a walk after Android closed the app | `src/recording/walkSession.ts` | Not yet |
| Distance, pace and time from raw GPS points | `src/domain` | Not yet outdoors |
| Steps of a walk from Health Connect | `src/steps/walkSteps.ts` | Not yet outdoors |
| Step meter: today's steps, live estimate during a walk | `src/steps/stepMeter.ts`, `src/ui/StepMeter.tsx` | No report yet |
| Dark design with AIBO name, icons and app icon | `src/ui/theme.ts`, `src/ui/components.tsx`, `src/ui/Icon.tsx` | New in 0.6.0, no report yet |
| Home: unfinished walk, this week, steps today, last 5 walks with route drawing | `src/app/(tabs)/index.tsx` | New in 0.6.0 |
| You: 12 weeks with chart, all walks, way to Settings | `src/app/(tabs)/you.tsx`, `src/ui/WeekChart.tsx` | New in 0.6.0 |
| Walk page with map, delete one or all walks | `src/app` | Worked in 0.2.0, new look in 0.6.0 |
| Loop suggestions for morning and evening | `src/suggest`, `server` | Screens looked fine in 0.2.0. No loop walked yet. |
| Google sign-in | `modules/google-sign-in`, `src/social` | **Works** (0.4.0) |
| Display name, sign out, delete account | `src/social/account.ts` | No report yet |
| Profile: username and preferred sports, seen by friends | `src/app/profile.tsx` | New in 0.7.0 |
| Friends: invite codes, remove, block, unblock | `src/ui/FriendsHome.tsx` | Not yet with two people |
| Share a walk with preview, start and end hidden, stop sharing | `src/domain/share.ts`, `src/app/share`, `src/app/shared` | Not yet with two people |
| Weekly leaderboard, only for those who join | `src/ui/Leaderboard.tsx`, `src/social/week.ts` | Not yet with two people |
| Release builds signed with AIBO's own key | `plugins/withReleaseSigning.js` | Installed (0.4.0) |

## Incomplete features

- **Goals and records.** Weekly totals exist since 0.6.0, the rest is planned for phase 5.
- **Altitude and speed** are saved for each point since 0.6.0, but not shown yet.
- **iOS:** never built or tested. Steps and Google sign-in have no iOS version.
- **Google Play:** no store listing, privacy policy or web page for account deletion. The last two are
  required for apps with accounts.

## Known bugs

Found in the audit of 2026-12-24, **not fixed yet**. All details: [TECHNICAL_DEBT.md](docs/audit/TECHNICAL_DEBT.md).

| ID | Bug | Evidence |
| --- | --- | --- |
| T2 | No warning when GPS is lost or location is switched off during a walk | Seen in the code |
| T19 | When the phone has no height, speed or accuracy, a point is saved with 0 instead of "missing". A point without accuracy then counts as perfectly accurate. | Read in the library's code |
| T12 | A shared walk older than the latest 50 cannot be stopped alone if it was deleted "here only" | Seen in the code |

Limits that are not bugs are listed in the README under "Known limits".

| Fixed in | Bug | Cause | Fix |
| --- | --- | --- | --- |
| 0.7.0 with its SQL file | A modified app could share impossible walks, fill the database, or read a name by blocking a known id (T7, part of T17) | Few checks in the database | Checks for date, speed, route and week, about 10 MB of routes for each person, blocking only for friends |
| 0.6.0 | A walk could be shared twice, and "Stop sharing" then left a copy that friends still saw (T1) | A new server id for every try, and "could not check" looked like "not shared" | One fixed id for each walk. If it cannot be checked, the page says so and offers no sharing. Extra copies from before must be removed once on the Friends tab. |
| 0.6.0 | Lists and the walk page stayed blank if loading failed (T6) | The error was only logged | A message with "Try again" |
| 0.5.1 | "Delete all walks" could leave shared walks visible to friends without saying so | Settings treated "still checking the sign-in" like "signed out" | It finishes the check first. If that fails, it asks before deleting only on the phone. Someone signed out is told to sign in first. |
| 0.5.1 | Without internet, the Friends tab showed only a spinner for about 25 seconds. For a minute after that, trying again could not work. | The Supabase library retries an expired sign-in for that long and then repeats the failure | `connect` in `supabaseBackend.ts` gives up at the first failure and starts a fresh connection. The stored sign-in stays. |

`npm audit` reports 21 moderate findings. All come from two file search packages (`glob`, `minimatch`) used
by build and test tools. The fix it offers would move Expo back to version 52, so do not run
`npm audit fix --force`. Look again with the next Expo version.

## Current architecture

```text
Screens (src/app, src/ui)
   |  only through src/services.ts, the one place that picks implementations
   +-- WalkSession, LocationRecorder    expo-location, foreground service
   +-- WalkRepository                   SQLite on the phone
   +-- StepSource, StepMeter            Health Connect, phone step sensor
   +-- RouteSuggester                   server/ on Vercel --> HeiGIT
   +-- Account, FriendsBackend,
       SharingBackend                   Supabase (Mumbai), Google sign-in
   +-- MapView                          MapLibre, OpenFreeMap
```

- React Native 0.88, Expo SDK 58, TypeScript. Android 8 and newer, 64-bit ARM.
- Calculations are plain TypeScript in `src/domain`, without network or phone.
- The phone keeps the original data. The server only gets copies of what a person shares.
- The full diagram and the reasons are in the README under "Architecture".

| Online service | Used for | How it is updated |
| --- | --- | --- |
| Vercel, `aibo-server-five.vercel.app` | Finding loops. Holds the HeiGIT key. | By hand. Pushing to GitHub does not update it. |
| Supabase, project `ypuysxzjqrqyeshisptf` | Accounts, friends, sharing | SQL files, run by hand in the SQL Editor |
| Google Cloud, project `AIBO` | Google sign-in | By hand. Tied to the app name and signing key. |

## Database changes

Never edit a migration that has been released. Add a new one.

**On the phone** (`src/storage/migrations.ts`, applied automatically)

| Version | Since app | Change |
| --- | --- | --- |
| 1 | 0.1.0 | `walks`, `segments`, `points` |
| 2 | 0.5.0 | `walks.share_id`, new table `hidden_places` |
| 3 | 0.6.0 | `points.altitude`, `points.altitude_accuracy`, `points.speed` |

**On Supabase** (`supabase/migrations`)

| File | Online since | Change |
| --- | --- | --- |
| `20261223000000_social.sql` | 2026-12-23 | `profiles`, `invites`, `friendships`, `blocks`, `shared_walks`, `weekly_distances`, access rules, four functions |
| `20261224000000_profiles.sql` | 2026-12-24 | `profiles.username`, `profiles.sports`, `created_at` on `profiles`, `friendships` and `shared_walks`, checks of shared walks and weeks |

The app cannot read `created_at` of walks and profiles: it would tell friends at what time of day someone shared.

Checked from outside on 2026-12-24: the new columns exist, and without signing in all six tables and the two functions
tried (`create_invite`, `delete_account`) refuse access. The file runs completely or not at all, so its checks are there
too, but they were only tested in the test database.

## Pending tasks

**Development**

1. Phase 2, once the owner approves the [plan](docs/PLAN-PHASE-2.md).
2. Read the dark map outdoors in sunlight. Parks stand out less than in the old light style.
3. Fix what the outdoor tests and the test with two people show.

**For the owner**

1. Install 0.7.0 and try **You → Edit profile**.
2. Do the [outdoor tests](README.md#outdoor-tests) on the OnePlus 13s. Distances and the leaderboard depend on them.
3. Try friends, sharing and the leaderboard with a second person.
4. Keep the signing key (`aibo-signing-key.zip`) safe. It is needed for every update and is not in this repository.
5. If Friends stops loading after a quiet week, start the paused project again in the Supabase dashboard.

## Next development phase

**Phase 1 of [DEVELOPMENT_ROADMAP.md](docs/DEVELOPMENT_ROADMAP.md), "Foundation", is complete** (0.6.0 and 0.7.0). Email sign-up was left out: the owner chose Google only for now. Next is phase 2,
the activity engine, after the owner's approval.

Planning: [requirements](docs/PRODUCT_REQUIREMENTS.md) · [architecture](docs/SYSTEM_ARCHITECTURE.md) ·
[database](docs/DATABASE_SCHEMA.md) · [API](docs/API_SPECIFICATION.md) ·
[comparison with Strava](docs/FEATURE_COMPARISON.md) · [ideas](docs/INNOVATION_BACKLOG.md)

The audit: [project](docs/audit/EXISTING_PROJECT_AUDIT.md) · [features](docs/audit/FEATURE_STATUS.md) ·
[architecture](docs/audit/ARCHITECTURE_REVIEW.md) · [technical debt](docs/audit/TECHNICAL_DEBT.md) ·
[product gaps](docs/audit/PRODUCT_GAP_ANALYSIS.md)
