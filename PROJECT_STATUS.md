# Project status

Last checked against the code: **2026-12-24**, version **0.9.0** (version code 11). Where AIBO is going:
[PROJECT_VISION.md](docs/PROJECT_VISION.md). The database online matches
this version, which needed no change there. 0.7.0 and 0.8.0 work with it too.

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
| App | `npm test`, `npm run typecheck`, `npm run lint` | 399 tests pass, no errors |
| Loop server | in `server`: `npm test`, `npm run typecheck` | 37 tests pass, no errors |
| Database rules | in `supabase`: `npm test`, `npm run typecheck` | 50 tests pass, no errors |

## Completed features

"Tested" means automated tests. The last column says what a person has confirmed on a real phone.

| Feature | Where | On a phone |
| --- | --- | --- |
| Record, pause, resume and finish an activity, also with the screen off | `src/recording` | Not yet outdoors |
| Pick up a walk after Android closed the app | `src/recording/walkSession.ts` | Not yet |
| Distance, pace and time from raw GPS points | `src/domain` | Not yet outdoors |
| Walk, run, ride and hike with their own rules | `src/domain/sports.ts`, `src/domain/config.ts` | New in 0.8.0 |
| GPS status while the app is open | `src/domain/gps.ts`, `src/ui/GpsMeter.tsx` | New in 0.8.0 |
| Current pace or speed, estimated climb | `src/domain/track.ts`, `src/domain/climb.ts` | New in 0.8.0 |
| Export one or all activities as GPX | `src/export` | New in 0.8.0 |
| Name and notes, only on the phone and in exported files | `src/app/edit/[id].tsx`, `src/domain/description.ts` | New in 0.9.0 |
| Splits, charts of pace and height with the place on the map | `src/domain/along.ts`, `src/ui/Splits.tsx`, `src/ui/AlongCharts.tsx` | New in 0.9.0 |
| Backup file with everything, restore, reminder after two weeks | `src/backup`, `src/ui/BackupCard.tsx` | New in 0.9.0 |
| Invented route for development builds | `src/recording/simulatedRecorder.ts` | Tests only, never on a phone |
| Steps of a walk from Health Connect | `src/steps/walkSteps.ts` | Not yet outdoors |
| Step meter: today's steps, live estimate during a walk | `src/steps/stepMeter.ts`, `src/ui/StepMeter.tsx` | No report yet |
| Dark design with AIBO name, icons and app icon | `src/ui/theme.ts`, `src/ui/components.tsx`, `src/ui/Icon.tsx` | New in 0.6.0, no report yet |
| Home: unfinished walk, this week, steps today, last 5 walks with route drawing | `src/app/(tabs)/index.tsx` | New in 0.6.0 |
| You: 12 weeks with chart for all sports or one, all activities, way to Settings | `src/app/(tabs)/you.tsx`, `src/ui/WeekChart.tsx` | New in 0.6.0 |
| Walk page with map, delete one or all walks | `src/app` | Worked in 0.2.0, new look in 0.6.0 |
| Loop suggestions for morning and evening | `src/suggest`, `server` | Screens looked fine in 0.2.0. No loop walked yet. |
| Google sign-in | `modules/google-sign-in`, `src/social` | **Works** (0.4.0) |
| Display name, sign out, delete account | `src/social/account.ts` | No report yet |
| Profile: username and preferred sports, seen by friends | `src/app/profile.tsx` | New in 0.7.0 |
| Friends: invite codes, remove, block, unblock | `src/ui/FriendsHome.tsx` | Not yet with two people |
| Share an activity with its sport and a preview, start and end hidden, stop sharing | `src/domain/share.ts`, `src/app/share`, `src/app/shared` | Not yet with two people |
| Weekly leaderboard, only for those who join | `src/ui/Leaderboard.tsx`, `src/social/week.ts` | Not yet with two people |
| Release builds signed with AIBO's own key | `plugins/withReleaseSigning.js` | Installed (0.4.0) |

## Incomplete features

- **Goals and records.** Weekly totals exist since 0.6.0, the rest is planned for phase 5.
- **Distance filter:** its values come from artificial data and still have to be tuned with real recordings (T15).
- **Backup** is made by hand and not encrypted. Android does not tell AIBO whether the file was saved, so the app asks.
- **iOS:** never built or tested. Steps and Google sign-in have no iOS version.
- **Google Play:** no store listing, privacy policy or web page for account deletion. The last two are
  required for apps with accounts.

## Known bugs

**Not fixed yet.** All details: [TECHNICAL_DEBT.md](docs/audit/TECHNICAL_DEBT.md).

| ID | Bug | Evidence |
| --- | --- | --- |
| T12 | A shared walk older than the latest 50 cannot be stopped alone if it was deleted "here only" | Seen in the code |

Limits that are not bugs are listed in the README under "Known limits".

| Fixed in | Bug | Cause | Fix |
| --- | --- | --- | --- |
| 0.8.0 | Nothing showed that GPS was lost or location switched off (T2) | The state was not known to the app | A GPS line on the Record tab, while the app is open |
| 0.8.0 | Missing height, speed or accuracy was saved as 0, so a point without accuracy counted as perfect (T19) | expo-location reports missing values as 0 | They are saved as missing. Recordings since 0.6.0 are corrected by the phone's database version 4. |
| 0.8.0 | Every new point loaded and calculated the whole recording again (T5) | Simple first version | Only new points are added |
| 0.8.0 | Rides lost about a fifth of their distance (T9) | One speed limit of 25 km/h for everything | A limit for each sport |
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
   +-- FileSharer                       GPX export and backup, Android share menu and file chooser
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
| 4 | 0.8.0 | `walks.sport`, old ones are walks. Zeros that meant "missing" become empty. |
| 5 | 0.9.0 | `walks.name`, `walks.notes`, `walks.unsaved_since` (when something first changed that is in no backup) |

The backup file has its own version number (`src/backup/backupFile.ts`). **When a new column or table holds data of the
person, add it to the backup too**, and keep reading older files.

**On Supabase** (`supabase/migrations`)

| File | Online since | Change |
| --- | --- | --- |
| `20261223000000_social.sql` | 2026-12-23 | `profiles`, `invites`, `friendships`, `blocks`, `shared_walks`, `weekly_distances`, access rules, four functions |
| `20261224000000_profiles.sql` | 2026-12-24 | `profiles.username`, `profiles.sports`, `created_at` on `profiles`, `friendships` and `shared_walks`, checks of shared walks and weeks |
| `20261224120000_sports.sql` | 2026-12-24 | `shared_walks.sport`, `walk` for everything shared before |

The app cannot read `created_at` of walks and profiles: it would tell friends at what time of day someone shared.

Checked from outside on 2026-12-24: the new columns exist (also `sport`), and without signing in all six tables and the two functions
tried (`create_invite`, `delete_account`) refuse access. The file runs completely or not at all, so its checks are there
too, but they were only tested in the test database.

## Pending tasks

**Development**

1. Tune the distance filter with real recordings, as 0.8.1 (step 9 of the [plan](docs/PLAN-PHASE-2.md)).
2. Read the dark map outdoors in sunlight. Parks stand out less than in the old light style.
3. Fix what the outdoor tests and the test with two people show.

**For the owner**

1. Install 0.9.0, save a backup and look at the charts of a real walk.
2. Do the [outdoor tests](README.md#outdoor-tests) on the OnePlus 13s, ideally one walk and one ride of known length.
3. Try friends, sharing and the leaderboard with a second person.
4. Keep the signing key (`aibo-signing-key.zip`) safe. It is needed for every update and is not in this repository.
5. If Friends stops loading after a quiet week, start the paused project again in the Supabase dashboard.

## Next development phase

**Phase 1 of [DEVELOPMENT_ROADMAP.md](docs/DEVELOPMENT_ROADMAP.md), "Foundation", is complete** (0.6.0 and 0.7.0). Email sign-up was left out: the owner chose Google only for now.
**Phase 2, "Activity engine", is built** (0.8.0) except tuning the filter, which needs outdoor recordings. **Phase 3, "Core product", is half
built**: 0.9.0 has everything on the phone. 0.10.0 brings photos, names for friends, a profile picture and sending later. It needs
a new SQL file and the owner's approval first ([plan](docs/PLAN-PHASE-3.md), steps 6 to 11).

Planning: [requirements](docs/PRODUCT_REQUIREMENTS.md) · [architecture](docs/SYSTEM_ARCHITECTURE.md) ·
[database](docs/DATABASE_SCHEMA.md) · [API](docs/API_SPECIFICATION.md) ·
[comparison with Strava](docs/FEATURE_COMPARISON.md) · [ideas](docs/INNOVATION_BACKLOG.md)

The audit: [project](docs/audit/EXISTING_PROJECT_AUDIT.md) · [features](docs/audit/FEATURE_STATUS.md) ·
[architecture](docs/audit/ARCHITECTURE_REVIEW.md) · [technical debt](docs/audit/TECHNICAL_DEBT.md) ·
[product gaps](docs/audit/PRODUCT_GAP_ANALYSIS.md)
