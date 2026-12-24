# Project status

Last checked against the code: **2026-12-24**, source version **0.5.1** (version code 7). **The latest
APK is 0.5.0**, the build of 0.5.1 was stopped before it finished.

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
| App | `npm test`, `npm run typecheck`, `npm run lint` | 243 tests pass, no errors |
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

- **Goals and weekly summaries** (the old Stage 4). Nothing is built.
- **iOS:** never built or tested. Steps and Google sign-in have no iOS version.
- **Google Play:** no store listing, privacy policy or web page for account deletion. The last two are
  required for apps with accounts.

## Known bugs

Found in the audit of 2026-12-24, **not fixed yet**. All details: [TECHNICAL_DEBT.md](docs/audit/TECHNICAL_DEBT.md).

| ID | Bug | Evidence |
| --- | --- | --- |
| T1 | A walk can be shared twice. "Stop sharing" and "Delete walk" then remove only the newer copy, and friends still see the first. The first can be removed on the Friends tab. | Reproduced |
| T2 | No warning when GPS is lost or location is switched off during a walk | Seen in the code |
| T6 | History stays blank if loading fails, the walk page too | Reproduced for History |
| T7 | The database accepts impossible shared walks from a modified app | Reproduced |
| T12 | A shared walk older than the latest 50 cannot be stopped alone if it was deleted "here only" | Seen in the code |

Limits that are not bugs are listed in the README under "Known limits".

| Fixed in | Bug | Cause | Fix |
| --- | --- | --- | --- |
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

**On Supabase** (`supabase/migrations`)

| File | Online since | Change |
| --- | --- | --- |
| `20261223000000_social.sql` | 2026-12-23 | `profiles`, `invites`, `friendships`, `blocks`, `shared_walks`, `weekly_distances`, access rules, four functions |

Checked from outside on 2026-12-23: without signing in, every table and function refuses access.

## Pending tasks

**Development**

1. Fix T1, T2 and T6, save altitude and speed (T4), then build a new APK. Waiting for approval.
2. Fix what the outdoor tests and the test with two people show.

**For the owner**

1. Do the [outdoor tests](README.md#outdoor-tests) on the OnePlus 13s. Distances and the leaderboard depend on them.
2. Try friends, sharing and the leaderboard with a second person.
3. Keep the signing key (`aibo-signing-key.zip`) safe. It is needed for every update and is not in this repository.
4. If Friends stops loading after a quiet week, start the paused project again in the Supabase dashboard.

## Next development phase

**Proposed: phase 0 of [UPGRADE_ROADMAP.md](docs/audit/UPGRADE_ROADMAP.md), "Trust what exists".** Waiting for the
owner's approval and the product vision. The goals and weekly summaries of the old Stage 4 are now part of
phases 3 and 4 there.

The audit: [project](docs/audit/EXISTING_PROJECT_AUDIT.md) · [features](docs/audit/FEATURE_STATUS.md) ·
[architecture](docs/audit/ARCHITECTURE_REVIEW.md) · [technical debt](docs/audit/TECHNICAL_DEBT.md) ·
[product gaps](docs/audit/PRODUCT_GAP_ANALYSIS.md)
