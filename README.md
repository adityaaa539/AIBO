# AIBO

An Android app that records walks, runs, rides and hikes: route, distance, time, pace or speed, climb and
steps. It also suggests loops to walk. Your activities stay on your phone unless you share one with friends. An account is optional
and only needed for friends. A small server is used only to find loops.

**Status:** Stage 1 (Track) and Stage 2 (Suggest) are written and their automated tests pass. The
outdoor tests [below](#outdoor-tests) still have to be done on a real phone. Stage 3
(Social) is written too. Google sign-in works on a real phone; friends, sharing and the leaderboard still
have to be tried with two people. Since 0.8.0 it records four sports and exports GPX files. Since 0.9.0
activities have names, notes, splits and charts, and everything can be saved in a backup file.

What is done, open and next: **[PROJECT_STATUS.md](PROJECT_STATUS.md)** · Where it is going:
[vision](docs/PROJECT_VISION.md), [roadmap](docs/DEVELOPMENT_ROADMAP.md)

Design: [docs/DESIGN.md](docs/DESIGN.md) · Plans:
[Stage 1](docs/PLAN-STAGE-1.md), [Stage 2](docs/PLAN-STAGE-2.md),
[Stage 3](docs/PLAN-STAGE-3.md) · Routing service:
[docs/ROUTING-API.md](docs/ROUTING-API.md)

## Set up (Windows)

You need no accounts and no API keys to build the app. The [server](#server) needs one key.

1. Install [Node.js](https://nodejs.org) 22.13 or newer.
2. Install JDK 17, for example [Microsoft OpenJDK 17](https://learn.microsoft.com/java/openjdk/download).
   Set `JAVA_HOME` to its folder.
3. Install [Android Studio](https://developer.android.com/studio). In **SDK Manager** install
   *Android SDK Platform 37*, *Build-Tools 37* and *Platform-Tools*. Set `ANDROID_HOME` to
   `%LOCALAPPDATA%\Android\Sdk` and add `%ANDROID_HOME%\platform-tools` to `Path`.
4. On the phone (Android 8 or newer): **Settings → About phone**, tap **Build number** seven times.
   Then switch on **USB debugging** in **Developer options**, connect the cable and accept the prompt.
5. Check that the phone is listed as `device`:

   ```bash
   adb devices
   ```

6. In the project folder:

   ```bash
   npm install
   ```

   ```bash
   npm run android:release
   ```

   The first build takes long because it downloads and compiles the Android libraries.

### Signing key

Android accepts an update only if it is signed with the same key as the installed app. AIBO's key is not
in this repository and must never be. To build an update of the published app, keep
`aibo-release.p12` and `signing.properties` together in a folder outside the project, and add its path to
`C:\Users\<you>\.gradle\gradle.properties`, with forward slashes:

```text
aibo.signing=C:/keys/aibo/signing.properties
```

Without it, a release build is signed with Expo's public test key. That is fine for trying things out,
but the phone will not accept it as an update of the published app.

Use a short folder path such as `C:\dev\AIBO`. Long Windows paths can break the native build.

If you were given an APK file, you can skip all of this: open the file on the phone and allow the
installation. It needs a 64-bit ARM phone, which nearly all current phones are.

The release version runs without the laptop, so use it outdoors. `npm run android` installs a
development version that loads its code from the laptop and does not work away from it.

To try recording without going outside, start the development version with an invented route around a park in Berlin.
It moves in real time at the speed of the chosen sport. A release cannot do this. In PowerShell:

```powershell
$env:EXPO_PUBLIC_SIMULATE = "1"; npm run android
```

### On the phone, before the first walk

1. Open the **You** tab, tap the settings symbol at the top right, then tap **Connect Health Connect**. On Android 14 and newer the phone
   itself counts steps, but only after an app has been connected. On older phones, install Health
   Connect from the Play Store and an app that writes steps to it, such as Google Fit or Samsung Health.
2. Tap **Start** and allow **precise** location **while using the app**.
3. If a recording has gaps: **You → Settings → Open app settings → Battery → Unrestricted**.

## Checks

```bash
npm test
```

```bash
npm run typecheck
```

```bash
npm run lint
```

GitHub runs these checks too, together with those of the two folders below, after every push.

All colours, sizes and text styles are in `src/ui/theme.ts`. After changing the wordmark in `src/ui/Wordmark.tsx`, draw
the app icons again with `node scripts/draw-icons.js`.

## Server

The `server` folder is one Vercel Function, `POST /api/loops`, online at
`https://aibo-server-five.vercel.app`. Pushing to GitHub does not update it. It holds the HeiGIT key, asks for loops
and map data, and measures each loop. It stores nothing, and its own log lines contain no locations.

```bash
cd server
```

```bash
npm install
```

```bash
npm test
```

To run your own: create a free key at [account.heigit.org](https://account.heigit.org), deploy the
`server` folder to Vercel (set it as the project's root directory), and add the key there as the
environment variable `HEIGIT_API_KEY`. Vercel's free plan is for personal, non-commercial use only. It
includes the one rate limit rule needed here. Add a firewall rule for paths
that start with `/api`: at most 4 requests per 60 seconds per IP address. Deploy again after adding
the key. Then put the address in `src/suggest/config.ts`.

## Database

The `supabase` folder holds the tables and access rules for friends and sharing. The SQL files are run
by hand in the project's SQL Editor, in the order of their names, each one once. Later changes need a new file. The tests run the
real rules in a Postgres inside Node, as a friend, a stranger, a former friend, a blocked person and
someone who is not signed in.

```bash
cd supabase
```

```bash
npm install
```

```bash
npm test
```

## Architecture

```mermaid
flowchart TD
  UI["Screens<br/>src/app, src/ui"] --> Session["WalkSession<br/>start, pause, recover"]
  UI --> Map["MapView<br/>src/map"]
  UI --> WalkSteps["loadWalkSteps"]
  UI --> Repo["WalkRepository"]
  UI --> Domain["Distance, pace, time<br/>src/domain"]
  UI --> Export["GPX export<br/>src/export"]
  Export --> Share["Android share menu"]
  UI --> Backup["Backup and restore<br/>src/backup"]
  Backup --> Share
  Backup --> Repo
  Session --> Recorder["LocationRecorder"]
  Session --> Repo
  UI --> Meter["StepMeter<br/>live, during a walk"]
  Meter --> Session
  Meter --> Sensor["Phone step sensor<br/>expo-sensors"]
  WalkSteps --> Source["StepSource"]
  Recorder --> Location["expo-location<br/>foreground service"]
  Location -- "points, also without a screen" --> Session
  Repo --> SQLite[("SQLite on the phone")]
  Source --> HC["Health Connect"]
  Map --> MapLibre["MapLibre + OpenFreeMap"]
  UI --> Account["Account<br/>src/social"]
  Account --> Google["Google sign-in<br/>modules/google-sign-in"]
  Account -- "only after signing in" --> Supabase[("Supabase<br/>supabase/")]
  UI --> Suggester["RouteSuggester<br/>src/suggest"]
  Suggester -- "rounded start, distance" --> Server["Server<br/>server/"]
  Server --> HeiGIT["HeiGIT: openrouteservice loops,<br/>OpenStreetMap data"]
```

Screens never call a library for location, steps, storage, maps or suggestions. `src/services.ts` is the one
place that picks the implementations.

- **Raw points are kept.** Every GPS point is stored with its accuracy. Distance is calculated from
  them, so better filter rules also improve old walks. The rules are in `src/domain/config.ts`;
  increase `TRACK_RULES_VERSION` when you change them.
- **Distance filter.** Ignores points less accurate than 25 m, movements under 8 m, and jumps faster than the sport allows:
  25 km/h for walks and hikes, 35 for runs, 100 for rides. Pauses and gaps over one minute are not joined by a line.
- **While recording** only new points are calculated (`createTracker` in `src/domain/track.ts`), so long activities stay fast.
- **Climb** averages the heights over a minute and counts only rises of 10 m or more (`src/domain/climb.ts`). If the phone
  gives too few good heights, it is unknown.
- **Splits and charts** (`src/domain/along.ts`) listen to the same calculation as the distance, so they always add up to it.
  The charts show averages over 2 minutes, for rides 1 minute. In simulations, shorter ones showed changes of pace that never happened.
- **Backup file.** One line of JSON for each activity, then the hidden circles and a checksum (`src/backup/backupFile.ts`).
  Restoring checks the whole file first and then adds what is missing in one step. An activity is recognised by its exact start time.
- **Interrupted walks.** Points are saved as they arrive. If Android closes the app, you can resume,
  finish or discard the walk when you open it again.
- **Suggestions.** The server measures loops: parks, main roads, lighting. The phone ranks them in
  `src/suggest/rank.ts`, so switching between Morning and Evening needs no new request.
- **Sharing.** `src/domain/share.ts` decides what others get: the sport, the date, rounded distance and time, and the
  route without its ends. The preview shows this same data, and nothing else is sent. The hidden circles
  are saved on the phone and used again, because a new circle for each walk would give the place away.
- **Database changes** go at the end of the list in `src/storage/migrations.ts`.

### Permissions

| Permission | Why |
| --- | --- |
| Precise location, while using the app | Route and distance. Background location is not requested. |
| Foreground service (location) | Keeps recording while the screen is off. |
| Notifications | Shows that recording is on. Recording also works if you refuse. |
| Read steps (Health Connect) | Steps today and during a walk. Nothing else is read or written. |
| Physical activity | Live step count during a walk. Recording also works if you refuse. |
| Biometrics | Comes with Google's sign-in component. AIBO does not use it and Android does not ask for it. |
| Internet, network state, Wi-Fi state | Map tiles and loop suggestions. |
| Vibrate | Added by the Expo template. AIBO does not use it. |

## Known limits

- Steps arrive late, because phones write them in batches. For five minutes after a walk the app
  shows them as incomplete. If there is no data it says so.
- Hiding start and end is not perfect. Someone who knows you may still guess where you live from the
  rest of a route. Places where you pause in the middle of a walk are not hidden.
- Distances on the leaderboard come from each person's phone and can be faked. They are updated only when
  the Friends tab is opened.
- Before a release on Google Play, apps with accounts also need a privacy policy and a web page where
  people can ask for deletion.
- The live step count is an estimate from the phone's step sensor. It stands still while the app is in the
  background and catches up when you open it. After the walk, the number from Health Connect is shown
  instead, so the two can differ.
- Steps cover the whole walk from start to finish, including pauses.
- The map needs internet. OpenFreeMap is free but has no uptime guarantee, and it sees which area
  you look at. Recording works offline.
- Some phone makers stop background apps even with a foreground service. After a phone restart,
  recording does not continue by itself.
- With the screen off, the phone hands over points about once a minute. If Android closes the app,
  the last minute or so can be lost.
- Climb is an estimate and can be tens of metres off. Phones measure height much less precisely than position.
- The heights in an exported file count from a mathematical earth shape (WGS 84), as the phone delivers them. They can
  differ from the height above sea level by tens of metres.
- An exported GPX file contains the exact route with start and end, names and notes. AIBO cannot read GPX, only its own backup.
- **A backup file contains everything, also where you live, and is not encrypted.** Keep it where only you have access.
  It is made by hand. Android does not tell AIBO whether the file was saved, so the app asks.
- Restoring also brings back activities that you deleted after the backup. Backups have about 0.15 MB for each hour of
  recording and can be read up to 150 MB, about 1,000 hours.
- Height in the chart counts from the start, because phones do not know the height above sea level well. It can be off by several metres.
- Name and notes stay on the phone. Friends do not see them.
- The GPS status is only up to date while the app is open. There is no warning while the screen is off.
- Friends who still use version 0.7.0 or older see every shared activity as a walk.
- Rides do not count for the weekly distance with friends.
- Everyone using the server shares about 250 searches a day and 6 a minute. These are the free limits
  of the routing service, which also has no uptime guarantee.
- Lighting is often missing in OpenStreetMap, for example for over 95% of streets in central Delhi and
  Mumbai. The app then says it is unknown. No suggestion means that a way is safe.
- A suggested loop is a line on the map. There are no spoken directions, and the loop is forgotten
  when Android closes the app.
- Only Android has been built. The iOS version is untested.

## Outdoor tests

Fill this in after testing the release version.

| Test | Goal | Result |
| --- | --- | --- |
| Phone and Android version | | OnePlus 13s, Android 17 |
| Walk 20 minutes with the screen off | Whole route visible afterwards | |
| Walk a route of known length | Distance within 5% | |
| Ride a route of known length | Distance within 5% | |
| Walk on flat ground, then up a known hill | Note the climb shown | |
| Switch location off and on during a walk | The Record tab says so | |
| Export an activity and open it in another app | Same route, date and sport | |
| Compare the splits with another app or a measured kilometre | Within 5% | |
| Slide a finger over the charts | Numbers and the place on the map follow, scrolling still works | |
| Save a backup, restore it after a new installation | Everything is back | |
| Count 500 steps by hand during a walk, read the app 10 minutes later | Note the difference | |
| Compare the live step count with the same 500 steps | Note the difference | |
| Force-stop the app during a walk, open it again | Walk can be resumed or finished | |
| Restart the phone | Saved walks are still there | |
| Delete one walk, then all walks | They are gone | |
| Find loops for Morning and Evening | Up to 3 loops with reasons | |
| Walk one suggested loop | It can be followed | |
