# Product gap analysis

Compared with a modern fitness platform such as Strava. The comparison is based on general knowledge of the product
and a short web search on 2026-12-24, not on a test of Strava's current app. Which features are paid changes often:
recording and sharing are reported as free; full segment leaderboards, routes and training analysis as paid
([overview](https://thedroidguy.com/strava-free-vs-subscription-1303540),
[earlier change](https://www.cyclingweekly.com/news/product-news/strava-overhaul-better-routes-more-training-analysis-leaderboard-for-paying-customers-only-455995)).

Gap: **small**, **medium** or **large**. Value is my estimate for a walking and running app.

| Area | AIBO today | Typical on such a platform | Gap | Value |
| --- | --- | --- | --- | --- |
| Activity recording | Walks, pause, recovery | Many sports, auto-pause, voice cues, manual entry, watches | Large | High |
| GPS tracking | Raw points, filter, screen off | Elevation, signal status, tuning by sport | Medium | High |
| Activity analysis | Distance, time, average pace, steps | Splits, charts, elevation, heart rate, best efforts | Large | High |
| Social feed | List of shared walks | Feed, reactions, comments, pictures | Large | High |
| User profiles | Display name | Picture, about, statistics, activities | Large | Medium |
| Followers | Mutual friends by code | Follow requests, public profiles, search | Large | Depends on the vision |
| Routes | Suggested loops | Build, save, share, directions, offline | Medium | High |
| Segments | None | Ranked stretches of road | Large | Medium, see below |
| Leaderboards | Weekly distance | By segment, club, age, challenge | Medium | Medium |
| Challenges | None | Monthly, group, sponsored | Large | High |
| Achievements | None | Records, badges, streaks | Large | High |
| Analytics | None beyond one walk | Weeks, months, trends, training load | Large | High |
| Notifications | Recording only | Social, goals, challenges | Large | Medium |
| Privacy controls | Private by default, ends hidden, preview | Visibility for each activity, own zones | **Small, partly ahead** | High |

## Privacy: ahead in some points, behind in others

**Ahead:** nothing is shared by itself, start and end are always cut, the circle is the same each time so the place
cannot be worked out, no time of day is shared, and a preview shows exactly what is sent.

**Still needed:** own privacy zones, visibility for each activity, a list of everything shared, a download of all
data.

## Check before building: segments

Strava holds patents on defining and matching segments
([US 9,116,922](https://uspto.report/patent/grant/9,116,922)) and on live segment results
([US 9,291,713](https://patents.google.com/patent/US9291713)). It
[sued Garmin](https://velo.outsideonline.com/road/road-gear/strava-sues-garmin-over-patent-infringement/?scope=anon)
over segments in 2025; that case is reported as withdrawn. **This is not legal advice. Ask a patent lawyer before
building segments for a commercial product.** Challenges, routes and own records give much of the same motivation.

## Check before a release on Google Play

- Health apps need a [declaration and a privacy policy](https://developer.android.com/health-and-fitness/health-connect/declare-access).
- Accounts, location in a foreground service, and content from users have their own rules. A feed with comments
  needs reporting and blocking. I could not check these policy pages here.

## Ideas that could set AIBO apart

| Idea | Why it fits | Built on | Effort |
| --- | --- | --- | --- |
| **Privacy as the main promise** | Most platforms start public. AIBO starts private and proves it with the preview. | Exists | S |
| **Honest numbers** | Shows how sure a distance is and says "unknown" instead of guessing | Raw points with accuracy | S |
| **Loops for the time of day** | Parks in the morning, lit streets in the evening, always with "unknown" where data is missing | Suggest | M |
| **Fair comparison** | Rank by progress against your own usual week, so beginners and experts can compete | Weekly distances | M |
| **Shared goal** | A group walks a distance together, everyone counts | Friends | M |
| **Meet halfway** | Suggests a loop between two friends without telling either where the other lives | Loop server, hiding | L |
| **Neighbourhood explorer** | Streets you have walked fill in on a private map, calculated on the phone | Raw points | M |
| **Private weekly review** | Summary calculated on the phone, AI wording only if you agree | Stage 4 plan | M |

The first three need little and use what already exists.
