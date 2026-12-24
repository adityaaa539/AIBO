# Comparison with Strava

Checked on 2026-12-24. How sure each statement is:

- **[S]** Strava says so itself: its [subscription features](https://support.strava.com/en-us/articles/15402044-strava-subscription-features) or [subscription page](https://www.strava.com/subscribe). I read search summaries of these pages, not the full pages.
- **[O]** Seen in the owner's screenshots of the app, 2026-12-24.
- **[G]** General knowledge of the product, not checked today.
- **[R]** Reported by others.

Nothing here describes how Strava works inside.

| Area | Strava | AIBO 0.9.0 | Our direction |
| --- | --- | --- | --- |
| Main navigation | Home, Maps, Workout, Groups, You [O] | Home, Maps, Record, Friends, You | Same structure, Record stands out |
| Recording | Free, many sports [S, G] | Walk, run, ride and hike, offline, no account, GPS quality shown | More sports |
| Routes | Suggestions, building and offline maps for subscribers [S, O] | Loops from where you are, free, with reasons | Save and build routes |
| Progress | 12-week chart for everyone [O], goals and training load for subscribers [S] | 12-week chart, for all sports or one | Records, trends, goals, free |
| Workouts | Strength series, mostly locked [O] | None | Not before phase 6, needs expert content |
| Social | Followers, kudos, comments, groups [O, G] | Friends, sharing with preview, weekly leaderboard | Feed, kudos, comments |
| Segments | Full leaderboards for subscribers [S] | None | Only after legal advice |
| Challenges | Yes [G] | None | Goals together instead of only against each other |
| Privacy | Many settings. A reviewer advises changing them before the first recording. [[R](https://nubiapage.com/strava-review-2026-app-login-website-download-free-plan/)] | Private from the start, ends hidden, preview | Keep as the main promise |
| Pictures, weather, heart rate, watches | Yes [G, weather: S] | None | Pictures in phase 3, the rest later |

## Gaps people talk about

- **Features moving behind payment.** The yearly review became paid, which drew
  [criticism](https://www.t3.com/tech/dear-strava-we-have-a-paywall-problem-thats-gone-a-step-too-far).
  Leaderboards and route building [did so earlier](https://www.bikeradar.com/news/strava-leaderboards-routes-subscription/).
- **Leaving with your data** and [limits for other apps](https://www.notebookcheck.net/Strava-just-pulled-a-Reddit-on-its-developer-community.1312468.0.html).

These are press reports and single opinions, not a survey.

## Can AIBO import from Strava?

Hardly. Strava's [API agreement](https://www.strava.com/legal/api) allows showing a person's Strava data only to that
person, so it could never appear in a feed or on a leaderboard. The 2024 version also excluded competing apps. I could
not confirm whether the current text still does. **Plan:** import files that people export themselves (GPX, FIT).

## Segments: check first

Strava holds patents on segments ([US 9,116,922](https://uspto.report/patent/grant/9,116,922),
[US 9,291,713](https://patents.google.com/patent/US9291713)) and sued Garmin over them in 2025; that case was reported
as withdrawn. This is not legal advice. Personal records on your own repeated routes and challenges give much of the
same motivation, but have a lawyer look at the exact design too.
