# Product requirements

Phases: [DEVELOPMENT_ROADMAP.md](DEVELOPMENT_ROADMAP.md).

- **Works:** built and covered by automated tests. What has been confirmed on a phone is in
  [PROJECT_STATUS.md](../PROJECT_STATUS.md).
- **Partly:** usable, but something from the prompt is missing.
- **Open:** nothing is built.

## A. Accounts

| Requirement | State | Phase |
| --- | --- | --- |
| Google sign-in, sign out, delete account, display name, session handling | Works | – |
| Email registration, sign-in, password reset | Left out for now, Google only (decided 2026-12-24) | Later |
| Unique username, preferred activities | Works since 0.7.0 | – |
| Picture | Open | 3 |
| Age and body measurements, optional and private | Open. Stay on the phone unless there is a reason to send them. | 5 |

## B. Recording

| Requirement | State | Phase |
| --- | --- | --- |
| Live route, distance, time, average pace, pause, resume, finish | Works | – |
| Screen off, recovery after interruption, offline | Works | – |
| Filter for inaccurate, repeated and jumping points, Haversine distance | Works, with a speed limit for each sport. Not tuned outdoors yet. | 2, step 9 |
| Altitude and speed of each point | Saved since 0.6.0. Used for the climb and in the export. | – |
| Run, ride, hike | Works since 0.8.0 | – |
| Other sports | Open | Later |
| Current pace, speed, elevation gain, GPS quality | Works since 0.8.0 | – |
| GPS warning | Partly: only while the app is open | Later |
| Simulation for development | Works since 0.8.0, not part of a release | – |
| Upload when the connection returns | Open. Sharing works only while online. | 3 |

## C. Activity page

| Requirement | State | Phase |
| --- | --- | --- |
| Map, distance, time, pace, steps, date, delete | Works | – |
| Name, notes, visibility | Name and notes since 0.9.0, only for yourself. Visibility: share or not. | 3 |
| Average speed for rides, climb | Works since 0.8.0 | – |
| Elevation profile, splits, pace and speed charts | Works since 0.9.0 | – |
| Calories as an estimate | Open. Needs weight, otherwise it stays unknown. | 5 |
| Photos | Open. Location data must be removed from each picture. | 3 |
| Weather | Open. Needs a service, and sends a rounded place to it. | 6 |

## D. Social

| Requirement | State | Phase |
| --- | --- | --- |
| Friends by code, block, share an activity, stop sharing | Works | – |
| Follow, followers, search, profile visibility | Open. Changes who can see what, see [open decisions](DEVELOPMENT_ROADMAP.md#decisions-for-the-owner). | 4 |
| Feed with pages, kudos, comments, notifications | Open | 4 |
| Report content | Open. Needed as soon as there are comments or public profiles. | 4 |

## E. Routes and maps

| Requirement | State | Phase |
| --- | --- | --- |
| Interactive map, own route, suggested loops with distance and surroundings | Works | – |
| Save, build, share and filter routes | Open | 5 |
| Elevation of a route | Open | 5 |
| Popular and nearby routes | Open. Needs many users, and must not reveal where one person walks. | 6 |

## F. Segments and leaderboards

| Requirement | State | Phase |
| --- | --- | --- |
| Weekly distance among friends who join | Works. The numbers come from each phone. | – |
| Personal records | Open | 5 |
| Segments and their leaderboards | Open. **Only after legal advice**, see [FEATURE_COMPARISON.md](FEATURE_COMPARISON.md#segments-check-first). | Later |

## G. Progress

| Requirement | State | Phase |
| --- | --- | --- |
| Distance, time and number of walks for each of 12 weeks, with a chart | Works since 0.6.0, for one sport since 0.8.0 | – |
| Months, years, trends, records, goals, elevation, consistency | Open | 5 |

## H. Challenges

| Requirement | State | Phase |
| --- | --- | --- |
| Goals, streaks with rest days, badges, milestones | Open | 5 |
| Challenges with friends and communities | Open. Results must be checked on the server. | 5 and 6 |

## Not in the prompt, but needed

- **Export and backup.** Export as GPX works since 0.8.0. A backup file that AIBO can restore works since 0.9.0.
- **Release on Google Play:** privacy policy, page for account deletion, declarations for health and location data.
- **Subscription page:** only when there is something to sell. Vercel's free plan does not allow commercial use.

## Definition of done for the first complete version

| # | From the prompt | State |
| --- | --- | --- |
| 1 | Register and log in | Partly: Google only |
| 2, 3 | Record a real activity, also in the background | Built, **not tested outdoors yet** |
| 4 | Reliable distance and time | Built, **not measured outdoors yet** |
| 5, 6 | Save, open again, see on a map | Works |
| 7 | Follow others | Partly: friends |
| 8 | Feed of real activities | Partly: list of shared walks |
| 9 | Kudos and comments | Open |
| 10 | Progress from real data | Partly: weeks |
| 11 | Privacy settings enforced | Works for what exists |
| 12 | Automated tests | Works |
| 13 | Handles lost connections | Works for what exists |
| 14 | Polished and consistent | New design in 0.6.0, waiting for the owner's opinion |
