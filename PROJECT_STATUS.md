# Project status

Last checked against the code: **2026-12-24**, app version **0.5.0** (version code 6).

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

| Checks | Command | Last result |
| --- | --- | --- |
| App | `npm test`, `npm run typecheck`, `npm run lint` | 236 tests pass, no errors |
| Loop server | in `server`: `npm test`, `npm run typecheck` | 37 tests pass, no errors |
| Database rules | in `supabase`: `npm test`, `npm run typecheck` | 26 tests pass, no errors |

## Completed features

"Tested" means automated tests. The last column says what a person has confirmed on a real phone.

| Feature | Where | On a phone |
| --- | --- | --- |
| Record, pause, resume and finish a walk, also with the screen off | `src/recording` | Not yet outdoors |
| Pick up a walk after Android closed the app | `src/recording/walkSession.ts` | Not yet |
| Distance, pace and time from raw GPS points | `src/domain` | Not yet outdoors |
| Steps of a walk from Health Connect | `src/steps/walkSteps.ts` | Not yet outdoors |
| Step meter: today's steps, live estimate during a walk | `src/steps/stepMeter.ts`, `src/ui/StepMeter.tsx` | No report yet |
| History, walk page with map, delete one or all walks | `src/app` | Screens looked fine in 0.2.0 |
| Loop suggestions for morning and evening | `src/suggest`, `server` | Screens looked fine in 0.2.0. No loop walked yet. |
| Google sign-in | `modules/google-sign-in`, `src/social` | **Works** (0.4.0) |
| Display name, sign out, delete account | `src/social/account.ts` | No report yet |
| Friends: invite codes, remove, block, unblock | `src/ui/FriendsHome.tsx` | Not yet with two people |
| Share a walk with preview, start and end hidden, stop sharing | `src/domain/share.ts`, `src/app/share`, `src/app/shared` | Not yet with two people |
| Weekly leaderboard, only for those who join | `src/ui/Leaderboard.tsx`, `src/social/week.ts` | Not yet with two people |
| Release builds signed with AIBO's own key | `plugins/withReleaseSigning.js` | Installed (0.4.0) |

## Incomplete features

- **Stage 4 (Smart):** goals and weekly summaries. Nothing is built.
- **iOS:** never built or tested. Steps and Google sign-in have no iOS version.
- **Google Play:** no store listing, privacy policy or web page for account deletion. The last two are
  required for apps with accounts.

## Known bugs

| # | Bug | Effect | Cause |
| --- | --- | --- | --- |
| 1 | "Delete all walks" can leave shared walks visible to friends | If it is tapped while the app is still checking the sign-in, the copies on the server stay and nothing is said. They can still be removed on the Friends tab. | `settings.tsx` treats "checking" like "signed out" |
| 2 | The Friends tab shows only a spinner for about 25 seconds when offline | Happens if the last sign-in check was over an hour ago. Then the message and "Try again" appear. It also makes bug 1 more likely. | The Supabase library retries an expired sign-in for that long |

Both were reproduced on 2026-12-24 and are not fixed yet. Limits that are not bugs are listed in the README under
"Known limits".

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

**On Supabase** (`supabase/migrations`)

| File | Online since | Change |
| --- | --- | --- |
| `20261223000000_social.sql` | 2026-12-23 | `profiles`, `invites`, `friendships`, `blocks`, `shared_walks`, `weekly_distances`, access rules, four functions |

Checked from outside on 2026-12-23: without signing in, every table and function refuses access.

## Pending tasks

**Development**

1. Fix bugs 1 and 2, then build a new APK.
2. Fix what the outdoor tests and the test with two people show.

**For the owner**

1. Do the [outdoor tests](README.md#outdoor-tests) on the OnePlus 13s. Distances and the leaderboard depend on them.
2. Try friends, sharing and the leaderboard with a second person.
3. Keep the signing key (`aibo-signing-key.zip`) safe. It is needed for every update and is not in this repository.
4. If Friends stops loading after a quiet week, start the paused project again in the Supabase dashboard.

## Next development phase

**Stage 4, Smart: goals and AI weekly summaries.** Not planned in detail and not approved. Before the plan:

- The outdoor tests should be done, because goals and summaries use the recorded distances and steps.
- To decide: which goals (steps, distance or walks a week), whether a summary really needs AI or can be
  calculated on the phone, what data would leave the phone, and what it would cost.
- To reuse: `loadTodaySteps`, `weekDistance` and `weekStart`, `listFinished`, and the step meter.
