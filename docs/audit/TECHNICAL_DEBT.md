# Technical debt

**Update 2026-12-24, version 0.6.0:** T1, T4 and T6 are fixed. T11 is partly solved (automatic checks, but no crash
reports or automatic builds). T18 is solved.

**Version 0.7.0** with its SQL file: T7 is fixed. T10 is solved for profiles, friendships and shared walks. T17 is partly
solved: names can no longer be read through blocking, tokens are still stored without extra encryption.

**Version 0.9.0**: the backup, the last open part of T3, is solved.
**Version 0.8.0** with its SQL file: T2, T3, T5, T9 and the missing values (first T19) are solved. T2 works while the app is open; there is no warning with the screen off. T15 waits for outdoor recordings.

Sorted by importance. **Confirmed** means reproduced by running it, **simulated** means artificial data, **read**
means seen in the code. Effort: S small, M medium, L large.

## Fix first

| ID | Problem | Effect | Evidence | Fix | Effort |
| --- | --- | --- | --- | --- | --- |
| T1 | A walk can be shared twice. If the walk page is opened without a connection, it offers "Share with friends" although the walk is shared. Sharing again overwrites the first id. | **"Stop sharing" and "Delete walk" remove only the newer copy. Friends still see the first one.** It can be removed on the Friends tab. | Confirmed: 2 copies, 1 left after Stop sharing. `share/[id].tsx`, `walk/[id].tsx` | Keep one id for each walk and reuse it. Show "unknown" while the server cannot be asked. | S |
| T2 | Nothing tells the walker that GPS is lost or location was switched off | A walk without a route is noticed only afterwards | Read: `walkSession.ts` has no such state | Watch the time of the last good reading and show it | S |
| T3 | No backup and no export | A lost, broken or reset phone loses every walk | Read: `allowBackup` is off, no export code | GPX and full export first, encrypted backup later | M |
| T4 | Altitude, speed and their accuracy are not saved | Elevation and better filters are impossible for all walks recorded until this is fixed | Read: `expoLocationRecorder.ts:60` | Add columns with a new phone migration | S |
| T5 | Every reading loads and calculates the whole walk again | Slower and more battery with each hour | Measured: 5, 13 and 37 ms after 1, 3 and 6 hours, on a computer | Keep the running walk in memory and add only new points | M |
| T6 | History and walk page show nothing if loading fails | Looks as if all walks were gone | Confirmed for History | Show an error and "Try again", as Friends does | S |

## Before more people use it

| ID | Problem | Effect | Evidence | Fix | Effort |
| --- | --- | --- | --- | --- | --- |
| T7 | The database accepts impossible shared walks, and up to 65 MB for each person | Broken pages for friends, full storage | Confirmed | Checks in a new migration, smaller limits | M |
| T8 | Free plans: Vercel's is for non-commercial use, Supabase's pauses, has 500 MB and no backups | A premium product may not run on them | Vercel: checked in Stage 2. Supabase: [pricing](https://supabase.com/pricing) | Paid plans before a commercial start (owner's decision) | S, costs money |
| T9 | Everything is a "walk", with a 25 km/h limit | Rides lose about 21% at 30 km/h | Simulated | Sport type and sport profiles | M |
| T19 | A missing height, speed or accuracy arrives as 0 (found 2026-12-24) | A point without accuracy counts as perfect, climb would be wrong | Read: `LocationResults.kt` in expo-location 58 | Turn these zeros into "missing" | S |
| T10 | No creation or change times in the database | No correct feed order, sync or abuse checks | Read | Add columns with defaults | S |
| T11 | No automatic checks on GitHub, no crash reports, releases built by hand in a temporary environment | Errors reach users unnoticed. A release depends on one key file. | Read: no `.github` folder | CI for tests and builds, crash reports with location data removed | M |
| T12 | Shared walks: only the latest 50 can be seen, and checking one downloads its whole route | An older share whose walk was deleted "here only" cannot be stopped alone | Read: `supabaseBackend.ts` | Paging, "My shared walks", ask only for the id | S |

## Improve along the way

| ID | Problem | Fix | Effort |
| --- | --- | --- | --- |
| T13 | `FriendsHome.tsx` does five jobs | Split it when the feed is built | M |
| T14 | Busy and error handling six times, subscribe code four times | One hook and one small store helper | S |
| T15 | GPS filter tuned on artificial data. With 8 m of simulated noise, a walk at 5 km/h came out 19.5% too long, a run at 11 km/h 5.8%. | Outdoor tests, then tune with real recordings kept as test data | M |
| T16 | The loop server is open to anyone and shares one daily limit | Cache by rounded place, ask for sign-in or app attestation if it is abused | M |
| T17 | Display name can be read through blocking by someone who knows the internal id; tokens without extra encryption | Tighten the rule with the next migration; secure storage | S |
| T18 | Sizes and spacing by hand, no icons, no app icon | Design tokens and shared parts | M |
| T19 | Texts are in the code, English and kilometres only | Text files and units, before the number of screens doubles | M |
| T20 | Health Connect, sensor and sign-in code without tests | One device test of the main path, checklist for the rest | M |

## Not debt

These look unusual but are on purpose: no background location permission, rounded shared numbers, no made-up
step numbers, public Supabase key in the code, database changes run by hand.
