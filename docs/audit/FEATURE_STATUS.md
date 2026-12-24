# Feature status

Checked against the code of 0.5.1 on 2026-12-24. The first column of marks is based on code and automated tests.
**A feature can be complete in code and still unproven on a phone**, so that is a separate column.

| Mark | Meaning |
| --- | --- |
| **Complete** | Works from screen to storage or server, with tests |
| **Incomplete** | Works, but a part people would expect is missing |
| **Unreliable** | A confirmed bug |
| **Missing** | Nothing there |

**UI only: none. Mocked or dummy data: none.** Every screen uses real storage, sensors or servers. Fake data exists
only in tests.

## Existing features

| Feature | Status | On a phone | What is missing or wrong |
| --- | --- | --- | --- |
| Start, pause, resume, finish, discard | Complete | Not outdoors | |
| Recording with the screen off | Complete | Not outdoors | The most important open test |
| Recovery after the app was closed | Complete | No | |
| GPS filter and distance | Incomplete | Not outdoors | Tuned on artificial data. Loses about 21% at 30 km/h (simulated). |
| GPS status while recording | Missing | | No sign that the signal is lost or location was switched off |
| Average pace and time | Complete | Not outdoors | No current pace |
| Steps of a walk (Health Connect) | Complete | Not outdoors | |
| Step meter, today and live | Complete | No report | |
| History list | Incomplete | Looked fine (0.2.0) | Blank page if loading fails (confirmed). No search, filter or totals. |
| Walk page with map | Incomplete | Looked fine (0.2.0) | No name, notes, splits or charts |
| Delete one or all walks | Complete | Not reported | |
| Loop suggestions | Complete | Looked fine (0.2.0) | Loops only, 1 to 10 km |
| Follow a loop | Incomplete | No | Line on the map only. Forgotten when the app closes. |
| Google sign-in | Complete | **Works** (0.4.0) | Android only |
| Display name, sign out, delete account | Complete | No report | Name cannot be changed later |
| Friends by code, remove, block | Complete | Not with two people | |
| Share a walk with preview | **Unreliable** | Not with two people | Can create a second copy that stays visible (confirmed) |
| Hide start and end | Complete | Not with two people | Only starts and ends, no own privacy zones |
| List of shared walks | Incomplete | Not with two people | Only the latest 50 |
| Weekly leaderboard | Complete | Not with two people | Numbers come from the phone and can be faked |
| Light and dark theme | Complete | Looked fine (0.2.0) | |

## Missing

| Area | Missing features |
| --- | --- |
| Recording | Activity types, auto-pause, splits, elevation, voice cues, manual entry, heart rate, watches |
| Analysis | Charts, records, totals by week or month, comparison, training load |
| Data | Backup, export and import (GPX), use on two phones |
| Profile | Picture, about text, statistics, profile page |
| Social | Reactions, comments, followers, clubs, finding people, reporting |
| Competition | Segments, challenges, achievements |
| Routes | Own routes, saving, sharing, directions, offline maps |
| Notifications | All, apart from the one shown while recording |
| Account | Other sign-in methods |
| Platforms | iOS, web |
