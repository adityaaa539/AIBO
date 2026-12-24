# Upgrade roadmap

**The order is replaced by [DEVELOPMENT_ROADMAP.md](../DEVELOPMENT_ROADMAP.md)**, which follows the owner's vision. The
tables below remain useful as background. Complexity: S small, M medium, L large. T numbers: [TECHNICAL_DEBT.md](TECHNICAL_DEBT.md).

## A. Keep the existing implementation

| Part | Why keep it | Depends on | Complexity | Risk of keeping |
| --- | --- | --- | --- | --- |
| Raw points in SQLite as source of truth | Offline, private, improvable | – | – | Low |
| Service interfaces and `services.ts` | Every upgrade below uses them | – | – | Low |
| Recording session and recovery | Careful and well tested | Outdoor tests | – | Medium until tested outdoors |
| Hiding ends, share preview | Better than usual, a selling point | – | – | Low |
| Database rules and their tests | Closed by default | – | – | Low |
| Google sign-in module | Works on a phone | – | – | Low |
| MapLibre, loop server | No map key, independent, unusual feature | – | – | Medium: free services without guarantee |
| Expo, React Native, Supabase | Fit the goals, no reason to change | – | – | Low |

## B. Improve the existing implementation

| ID | Change | Importance | Depends on | Complexity | Risk |
| --- | --- | --- | --- | --- | --- |
| B1 | Fix double sharing (T1) | **Critical**, privacy | – | S | Low |
| B2 | Save altitude and speed (T4) | **High**: each day without it loses data for good | Phone migration | S | Low, only adds columns |
| B3 | Warn when GPS is lost (T2) | High | – | S | Low |
| B4 | Errors on History and walk page (T6) | High | – | S | Low |
| B5 | Tune the GPS filter with real walks (T15) | High: every number depends on it | Outdoor tests, B2 | M | Medium: old distances change |
| B6 | Export as GPX and complete data (T3) | High | – | M | Low. Must warn that exports contain the home address. |
| B7 | Database checks, times and limits (T7, T10, T17) | High before more users | New migration, run by the owner | M | Medium: must accept existing rows |
| B8 | All my shared walks, with paging (T12) | Medium | – | S | Low |
| B9 | Own privacy zones, visibility for each activity | High before a larger audience | B7 | M | Medium: mistakes expose places |
| B10 | Name and notes for walks, change display name | Medium | Phone migration | S | Low |

## C. Refactor the existing implementation

| ID | Change | Importance | Depends on | Complexity | Risk |
| --- | --- | --- | --- | --- | --- |
| C1 | Update the running walk instead of reloading it (T5) | High for long activities | Existing tests | M | Medium: core of recording |
| C2 | From walk to activity with sport profiles (T9) | High: needed for running and cycling | B2 | M | Medium. Add a column, do not rename tables. |
| C3 | Design system: tokens, icons, sheets, charts, app icon (T18) | High for a premium feel | Design direction | L | Low, screen by screen |
| C4 | Shared hook and store helper (T14) | Low, do it with C3 | – | S | Low |
| C5 | Split the Friends page, cache server data (T13) | Medium, do it with the feed | D5 | M | Low |
| C6 | Texts and units in one place (T19) | Medium | – | M | Low, but touches every screen |

## D. Build new functionality

| ID | Feature | Importance | Depends on | Complexity | Risk |
| --- | --- | --- | --- | --- | --- |
| D1 | Automatic checks and builds, crash reports (T11) | High: protects everything after it | Signing key as a GitHub secret (owner) | M | Medium: key handling, privacy of reports |
| D2 | Splits, elevation, pace chart, records | High: main gap | B2, C2, C3 | M | Medium: phone altitude is imprecise |
| D3 | Weeks, months, trends, goals, streaks | High | D2 | M | Low |
| D4 | Auto-pause, voice cues, manual entry | High | C1, C2 | M | Medium: needs outdoor tests |
| D5 | Feed with reactions and comments, profiles | High if social is the focus | B7, B9, C5 | L | High: moderation and reporting needed |
| D6 | Encrypted backup, second phone | High | Outbox, paid plan | L | High: health and location data on a server |
| D7 | Notifications | Medium | D5 | M | Medium: extra service, easily annoying |
| D8 | Save, build and share routes, directions | Medium | C3, routing limits | L | Medium: daily limit is too small |
| D9 | Challenges and achievements | High | D3, checks on the server | M | Medium: cheating |
| D10 | Followers and public profiles | Depends on the vision | D5, B9 | L | High: changes the privacy promise |
| D11 | Heart rate and watches | Medium | C2 | L | Medium: many devices, more sensitive data |
| D12 | Segments | Medium | PostGIS, D10, **legal advice** | L | **High**: patents, cheating, privacy |
| D13 | iOS | Depends on the vision | Mac or build service, Apple account | L | Medium |

## E. Experimental features

Small trials behind a switch. Keep only what people use.

| ID | Idea | Importance | Depends on | Complexity | Risk |
| --- | --- | --- | --- | --- | --- |
| E1 | Show how sure a distance is | Sets AIBO apart | B5 | S | Low |
| E2 | Ranking by own progress | Fairer motivation | D3 | M | Low |
| E3 | Neighbourhood explorer | Reason to walk new streets | B2 | M | Low, stays on the phone |
| E4 | Group goal | Social without pressure | D9 | M | Low |
| E5 | AI wording for the weekly review | Nice to have | D3, consent | M | Medium: cost, data leaves the phone |
| E6 | Meet halfway | Unusual | Loop server, D5 | L | High: must not reveal homes |

## Order

Each phase ends with a tested app version and your approval before the next.

| Phase | Goal | Tasks |
| --- | --- | --- |
| 0 | **Trust what exists** | B1, B2, B3, B4, D1, outdoor tests, test with two people |
| 1 | **Record well** | B5, B6, B7, B8, C1, C2 |
| 2 | **Look and feel** | C3, C4, C6, B10 |
| 3 | **Understand activities** | D2, D3, D4, E1 |
| 4 | **Motivation** | D9, E2, E3, E4 |
| 5 | **Social** | B9, C5, D5, D7 |
| 6 | **Grow** | D6, D8, then D10, D11 and D13 as the vision requires |
| Later | **After legal advice** | D12 |

Phase 0 comes first because a wrong distance or a leaked walk costs more trust than a missing feature.

## Decisions for the owner

1. **Reach:** friends only, or also followers and public profiles? This shapes database and privacy most.
2. **Sports:** walking and running, or cycling too?
3. **Data:** only on the phone, or an optional backup online?
4. **Business:** personal project or commercial product? Commercial use needs paid hosting.
5. **Platforms:** Android only for now, or iOS too?
