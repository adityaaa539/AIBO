# Existing project audit

Audit of version 0.5.1 (source code), done on 2026-12-24. No app code, database, dependency or configuration was changed.

Other parts: [feature status](FEATURE_STATUS.md) · [architecture review](ARCHITECTURE_REVIEW.md) ·
[technical debt](TECHNICAL_DEBT.md) · [product gaps](PRODUCT_GAP_ANALYSIS.md) · [roadmap](UPGRADE_ROADMAP.md)

## How it was done

- All app, server, database and native source code was read, about 5,000 lines without tests and documents.
- All automated checks were run: 243 app tests, 37 server tests, 26 database tests, type checks, lint.
- Suspected problems were tried out in a copy outside the repository. Findings are marked:
  **confirmed** (reproduced by running it), **simulated** (artificial data) or **read** (seen in the code).
- **Not possible here:** running the app on a phone. What a person has confirmed on a phone is marked separately.

## Summary

| Area | Health | Main reason |
| --- | --- | --- |
| Code quality and tests | Good | Clear parts, strict types, 93% of lines covered |
| Recording | Good code, unproven | No outdoor test has been done yet |
| Privacy | Good design, one real bug | A walk can be shared twice, and one copy then stays visible |
| Database rules | Good | Every table is closed by default, 26 tests with different people |
| Analysis | Thin | Distance, time, average pace and steps only |
| Social | Small and working in tests | Friends by code, shared walks, weekly table |
| Design | Plain and consistent | No icons, app icon, charts or visual identity |
| Operations | Weak | No CI, crash reports, backup or export |
| Ready for many users | No | Free plans, one of them for non-commercial use only |

## 1. Directory structure

| Folder | Content |
| --- | --- |
| `src/app` | Screens. The file path is the route. |
| `src/ui` | Shared components, theme, texts, hooks |
| `src/domain` | Calculations: distance, pace, hiding ends, sharing. No phone or network. |
| `src/recording`, `src/location` | Recording a walk, permissions, current place |
| `src/storage` | SQLite on the phone, with migrations |
| `src/steps` | Health Connect and the live step sensor |
| `src/suggest` | Loop suggestions, app side |
| `src/social` | Account, friends, sharing, leaderboard |
| `src/map` | Map component |
| `modules/google-sign-in` | Own Android module in Kotlin, 69 lines |
| `plugins` | Build settings: memory and release signing |
| `server` | One Vercel Function that finds loops |
| `supabase` | Database migration and rule tests |
| `docs` | Design, stage plans, routing notes, this audit |

## 2. Frontend

React Native 0.88, Expo SDK 58, React 19, TypeScript 6 in strict mode. `src/services.ts` builds all services once
and hands them to screens through a React context. Screens never call a library for location, storage, steps,
maps or the network directly. Tests replace the services, so whole screens are tested with real storage logic.

## 3. Backend

Two independent parts:

- **Loop server** (`server/`): a stateless Vercel Function in Frankfurt. It asks HeiGIT for up to six loops
  and for OpenStreetMap data, then measures parks, main roads and lighting. It stores nothing.
- **Supabase** (Mumbai): sign-in and a Postgres database. There is no own API server. The app talks to the
  database directly, and database rules decide what each person may do.

## 4. Database

**On the phone** (SQLite, version 2): `walks` → `segments` (stretches between pauses) → `points`
(time, latitude, longitude, accuracy), plus `hidden_places`. Deleting a walk deletes its segments and points.
Only one unfinished walk is allowed.

**On Supabase** (one migration):

```mermaid
erDiagram
  auth_users ||--o| profiles : has
  profiles ||--o| invites : "one open code"
  profiles ||--o{ friendships : "pair, smaller id first"
  profiles ||--o{ blocks : blocks
  profiles ||--o{ shared_walks : shares
  profiles ||--o{ weekly_distances : "one per week"
```

Shared routes are stored as JSON, up to 300 kB each and 500 for each person. No table has a creation time.

## 5. Authentication and authorization

- Google sign-in through Android's Credential Manager with a nonce, exchanged for a Supabase session.
- Row level security is on for every table. People who are not signed in can read and call nothing.
- Friends read each other's shared walks and weekly distance. Blocking and removing end that at once.
- Accounts can be deleted in the app, with everything on the server.
- The loop server has no sign-in. It is limited to 4 requests a minute for each IP address.

## 6. API endpoints

| Endpoint | Purpose | Protection |
| --- | --- | --- |
| `POST /api/loops` (Vercel) | Loops around a rounded start point | Input checks, rate limit |
| Tables through Supabase REST | Profiles, friends, blocks, shared walks, weekly distances | Sign-in and row level security |
| `create_invite`, `accept_invite`, `block_person`, `delete_account` | Actions that touch several tables | Sign-in, act only for the caller |

## 7. Navigation

Expo Router. Five tabs: Record, Suggest, Friends, History, Settings. Three pages on top: `walk/[id]`,
`share/[id]` (preview) and `shared/[id]`. The tab bar shows text only.

## 8. UI and design system

Six shared parts (`Button`, `Card`, `Stat`, `Field`, `Body`, `Row`) and a theme with eight colors for light and
dark. Used consistently. Font sizes and spacing are written out in each file. No icons, no charts, no
animations, no app icon of its own. All texts are English and in the code.

## 9. GPS and location

`expo-location` with a foreground service, highest accuracy, a reading every 3 seconds. With the screen off, points
arrive about once a minute. "Allow all the time" is not requested. The app asks for precise location and explains
problems. **Only time, position and accuracy are kept. Altitude and speed are thrown away** (read:
`expoLocationRecorder.ts:60`).

## 10. Activity tracking

Start, pause, resume, finish, discard. Points are saved as they arrive, so a walk survives the app being closed.
Late points still reach the right stretch. The filter ignores readings worse than 25 m, jumps over 25 km/h
and drift. There is no activity type: everything is a walk. Walks cannot be renamed or edited.

## 11. Maps

MapLibre with OpenFreeMap tiles, no key. Shows the live position, the recorded route and suggested loops.
Needs internet. No offline maps, map styles or colors by pace.

## 12. Social

Mutual friends by one-time code, removing, blocking, shared walks with hidden start and end, weekly distance
for those who join. No feed reactions, comments, profiles, followers or notifications.

## 13. Analytics

Distance, time, average pace and steps for one walk; today's steps; this week's distance on the leaderboard.
No charts, splits, records or trends. The app collects no usage data.

## 14. Third-party services

| Service | Use | Limit that matters |
| --- | --- | --- |
| HeiGIT | Loops, map data | About 250 searches a day for all users together |
| Vercel, free plan | Loop server | Personal, non-commercial use only |
| Supabase, free plan | Accounts, sharing | 500 MB, paused after a week without use, no backups |
| Google Cloud | Sign-in | Sign-in screen is still in "Testing" |
| OpenFreeMap | Map tiles | No uptime guarantee |
| Health Connect | Steps | Android only, delayed |

## 15. Dependencies and configuration

23 packages in the app, 2 in the server, none in the database part besides tests. Versions match Expo SDK 58.
`npm audit`: 21 moderate findings, all in build and test tools. Public values (Supabase address, publishable
key, Google client id) are in the code on purpose. The HeiGIT key is only in Vercel, the signing key only
in the owner's hands. A search through the whole git history found no secret keys.
