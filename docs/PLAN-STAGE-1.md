# Stage 1 plan: Track

Status: **approved and built.** The outdoor tests are still open. See [PROJECT_STATUS.md](../PROJECT_STATUS.md).
Versions and docs checked on 2026-12-23. The design is in [DESIGN.md](DESIGN.md).

## Changes to the brief

| Brief | Finding | Proposal |
| --- | --- | --- |
| `react-native-health-connect` | The latest version, 6.0.0, needs React Native 0.89. Expo SDK 58 (current stable) uses 0.88. | Pin version 5.2.x until Expo moves to 0.89. |
| Build with `npx expo run:android --device` | The default debug build loads its code from the laptop, so it is not suitable for outdoor walks. | Use it for development. For outdoor tests add `--variant release`. |
| Fewest permissions | `expo-location` can record from a foreground service without background location, if the walk starts while the app is open. | Do not request "Allow all the time". |
| Live pedometer as an optional estimate | It needs an extra permission (physical activity). | Leave it out of Stage 1. Show steps after the walk. |
| Phone needs an app writing steps | Android 14+ with SDK extension 20+ can count steps itself, but only once an app has been granted step access. | Check the phone first. Without a source, show "No step data", never 0. |

`expo-location/next` is a newer API but still beta, so we use the stable one.

## Main choices

- Expo SDK 58, React Native 0.88, TypeScript. Compile SDK 37, target SDK 36, minimum Android 8 (API 26, required by Health Connect).
- Map: MapLibre 11 with the OpenFreeMap "Liberty" style. It is free, allows commercial use and needs no key, but has no uptime guarantee. The style URL lives in one config file and attribution stays visible. Without a connection the route is still recorded.
- Permissions: precise location while using the app, foreground service, notifications, internet and Health Connect Steps (read).

## Structure

```text
Screens (Record, History, Walk detail, Settings)
        |
WalkSession (start, pause, resume, stop, recover)
        |
        +-- LocationRecorder --> expo-location + expo-task-manager
        +-- StepSource       --> react-native-health-connect
        +-- WalkRepository   --> expo-sqlite
MapView wrapper              --> MapLibre
domain/ (distance, pace, filters: plain TypeScript, no libraries)
```

`RouteSuggester` belongs to Stage 2 and is not created yet.

**Data:** `walks` (status, start, end, steps and step status), `segments` (one per stretch between pauses) and `points` (segment, time, latitude, longitude, accuracy). Every raw point is saved as it arrives. Distance is calculated from the points. Migrations use SQLite's `user_version`.

**Pause** stops location updates and closes the segment. No distance is added across the gap.

**Recovery:** on opening, an unfinished walk offers Resume, Finish or Discard. If Android killed the app, the missing stretch is shown as a gap and not guessed.

**Steps** are read for the walk's time window after Stop. Android may write them a minute or more late, so the app shows "Waiting for step data" and rechecks when the walk is opened.

## Steps, one commit or more each

1. **Setup check:** laptop and phone results reviewed, step source confirmed.
2. **App skeleton:** Expo project, tests, lint, `.gitignore`, README. Check: it installs on the phone.
3. **Distance and pace**, tests first: accuracy over 25 m, speed over 25 km/h, standing still, pauses.
4. **Storage**, tests first: migrations, save, list, delete one, delete all, find unfinished walk.
5. **Recording:** permissions, notification, pause, resume, recovery. Check: 5 minutes with the screen off. This is the riskiest part, so it comes before the screens are polished.
6. **Map:** live route, attribution.
7. **History and walk detail:** saved map, delete, privacy note.
8. **Health Connect steps**, including the no-source, refused and late cases.
9. **Outdoor tests** and results in the README. Then stop.

## Done when

- [ ] 20-minute walk recorded with the screen off, route visible afterwards
- [ ] Distance within about 5% on a known route under open sky
- [ ] App steps compared with 500 counted by hand, difference recorded in the README
- [ ] Walks survive an app restart and can be deleted
- [ ] Tests pass and the app installs on the phone

The first three need you, outdoors with the phone.

## Known risk

Some phone makers stop background apps to save battery, even with a notification showing. If step 5 shows this, we set the app's battery use to "Unrestricted" on the phone and document it.
