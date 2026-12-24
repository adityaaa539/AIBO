# Architecture review

**Verdict: keep the architecture and extend it.** Nothing found here justifies a rebuild. The parts that need
work are named below. Numbers such as T1 refer to [TECHNICAL_DEBT.md](TECHNICAL_DEBT.md).

## What is good and should stay

| Decision | Why it helps |
| --- | --- |
| Raw points are the source, distance is calculated | Better filters improve old walks too |
| Libraries behind small interfaces, chosen in one file | A map, database or step source can be replaced alone |
| Calculations without phone or network | Fast tests, and usable on a server later |
| Session works in turn, one step at a time | Double taps and late points cannot corrupt a walk |
| Preview and sent data are the same object | What you see is what friends get |
| Closed database with explicit permissions | A forgotten rule means no access instead of a leak |
| Migrations from the first version | Changes without losing data |

## Findings by topic

### Poor architectural decisions
- Altitude and speed are not saved (T4). They cannot be recovered later. This is the costliest omission.
- "Walk" is built into tables, names and texts: 33 of 60 source files. Other sports need a type (T9).
- The phone is the only place a walk exists. That is good for privacy, but there is no way out: no backup,
  no export (T3).
- `FriendsHome.tsx` loads and shows leaderboard, walks, friends, invites and blocks in one part (T13).

### Duplicated code
- "Busy, run, show an error" is written six times in the screens (T14).
- The same subscribe and notify code exists four times (T14).
- Distance to a line and metres per degree exist in both app and server. They are separate programs, so this is
  acceptable until a third copy appears.

### Unnecessary dependencies
Not imported by the app and only optional for Expo Router: `react-native-gesture-handler`,
`react-native-reanimated`, `react-native-worklets`, `react-dom`. **Do not remove them now:** charts and
animations for the new design will probably need the first three.

### Performance
- While recording with the screen on, every reading loads the whole walk from storage again, every 3 seconds, and
  calculates everything again (T5). Measured on this fast computer, per update: 5 ms after 1 hour, 13 ms after 3,
  37 ms after 6. A phone will be several times slower. Fine for walks, not for long rides.
- The walk page downloads the full shared route, up to 300 kB, only to learn whether it still exists (T12).
- History loads all walks at once. Fine for some hundreds.

### Database design
- No creation or change time on any table. A feed, sync or abuse check needs them (T10).
- Routes as JSON are fine for showing them. Segments or "near me" need map types (PostGIS).
- The server accepts nonsense from a modified app (confirmed): a route of `[1,"x"]`, points outside the world, a
  walk in the year 2999, 300 km in one second (T7).
- One person can store up to 65 MB (measured with the largest route). About eight such people fill the free 500 MB (T7).

### Security
No critical hole was found. What remains:

| Finding | Severity | Status |
| --- | --- | --- |
| Second shared copy stays visible (T1) | High, privacy | Confirmed |
| Unchecked shared data (T7) | Medium | Confirmed |
| Anyone can use up the daily loop searches (T16) | Medium | Read |
| Someone who knows a person's internal id can block them and then read their display name (T17) | Low | Confirmed |
| Sign-in tokens lie in the app's private storage without extra encryption (T17) | Low | Read. Android keeps other apps out. |

### State management
Small stores with `useSyncExternalStore` for session, account, step meter and chosen loop. Clear and enough today.
Server data has no cache: each visit to Friends loads everything again. A feed with paging will need a
cache, for example TanStack Query. Decide that when the feed is built.

### Inconsistent UI
Little inconsistency, but no real system: font sizes and spacing are repeated by hand, the tab bar has no icons, and
Friends mixes five purposes on one page. Charts, sheets, lists and empty states have no shared parts.

### Scalability
- Loop suggestions: about 250 a day for everyone.
- Leaderboard: calculated on phones, updated only when Friends is opened. It cannot be trusted for challenges.
- Shared walks: latest 50, no paging.
- Hosting plans: see T8.

### Missing error handling
- History stays blank if loading fails (confirmed). The walk page has the same pattern (T6).
- No message when GPS is lost during a walk (T2).
- No page for unexpected crashes, and nobody learns about them (T11).

### Missing tests
93% of lines are covered. Untested: the Health Connect connection, the step sensor, the wiring in `services.ts`
and the Kotlin sign-in. There is no test of the finished app on a device, and tests do not run by themselves (T11).

## Recommended architecture

```mermaid
flowchart TD
  subgraph Phone
    UI["Screens and design system"] --> S["Services"]
    S --> Rec["Recorder<br/>sport profiles"]
    S --> Ana["Analysis<br/>splits, elevation, records"]
    S --> DB[("SQLite<br/>source of truth")]
    Rec --> DB
    DB --> Ana
    DB --> Q["Outbox<br/>only what you chose to share or back up"]
  end
  Q --> API
  subgraph Supabase
    API["Tables with rules"] --> PG[("Postgres<br/>PostGIS when segments come")]
    PG --> Jobs["Server functions<br/>check, rank, notify"]
  end
  S --> Loop["Loop server"]
  Jobs --> Push["Push notifications"]
```

1. **The phone stays the source of truth.** Recording works offline and without an account.
2. **From "walk" to "activity" step by step.** Add a sport column with "walk" as default. Do not rename the
   existing tables. Sport profiles hold speed limits and display rules.
3. **Analysis as its own part** in `src/domain`, saved with a version number, as distance is today.
4. **An outbox for sending.** Shares, reactions and backups wait in SQLite until there is a connection. Each item
   has a fixed id, so nothing is sent twice. This also removes the cause of T1.
5. **The server checks what others see.** Rankings and challenges are calculated there.
6. **Supabase stays.** It already covers sign-in, rules, storage for pictures and server functions.
7. **Old app versions keep working.** The database only gets additions until old versions are gone.
